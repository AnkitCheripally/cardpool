package com.cardpool.service;

import com.cardpool.common.ApiException;
import com.cardpool.domain.*;
import com.cardpool.dto.Dtos;
import com.cardpool.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;

/**
 * Mandatory pre-check before ANY transaction: card active, bank maintenance,
 * merchant eligibility, min/max amount, remaining daily/monthly limit,
 * wallet balance >= amount + ₹5 (or UPI funding), velocity cap.
 */
@Service
public class CardPreCheckService {
    public static final long VELOCITY_LIMIT_PER_HOUR = 10;
    private final CardOfferInstrumentRepository cards;
    private final BankAccountRepository banks;
    private final TransactionIntentRepository txs;
    private final LedgerService ledgerService;
    private final long commissionPaise;

    public CardPreCheckService(CardOfferInstrumentRepository cards, BankAccountRepository banks,
                               TransactionIntentRepository txs, LedgerService ledgerService,
                               @Value("${cardpool.commission-paise:500}") long commissionPaise) {
        this.cards = cards; this.banks = banks; this.txs = txs;
        this.ledgerService = ledgerService; this.commissionPaise = commissionPaise;
    }

    public long commissionPaise() { return commissionPaise; }

    public static long estimatedDiscount(CardOfferInstrument card, long amountPaise) {
        long d = amountPaise * card.getDiscountBasisPoints() / 10_000;
        if (card.getMaxDiscountPaise() > 0) d = Math.min(d, card.getMaxDiscountPaise());
        return d;
    }

    public static List<String> merchantsOf(CardOfferInstrument card) {
        if (card.getMerchants() == null || card.getMerchants().isBlank()) return List.of();
        return Arrays.stream(card.getMerchants().split(",")).map(String::trim).toList();
    }

    @Transactional(readOnly = true)
    public Dtos.PreCheckResponse precheck(Long userId, Dtos.PreCheckRequest req) {
        CardOfferInstrument card = cards.findById(req.cardId())
                .orElseThrow(() -> ApiException.notFound("Card offer"));
        Merchant merchant = parseMerchant(req.merchant());
        FundingSource funding = parseFunding(req.fundingSource());
        long amount = req.amountPaise();
        long discount = estimatedDiscount(card, amount);
        long total = amount + commissionPaise;

        String code = rejectionCode(userId, card, merchant, amount, funding, true);
        if (code == null) {
            return new Dtos.PreCheckResponse("ELIGIBLE", "ELIGIBLE",
                    "Card is eligible. You save ₹" + (discount / 100) + " with a ₹5 platform commission.",
                    discount, commissionPaise, total, null);
        }
        Long suggested = suggestAlternative(userId, card, merchant, amount, funding);
        return new Dtos.PreCheckResponse("REJECTED", code, messageFor(code),
                discount, commissionPaise, total, suggested);
    }

    /** Returns rejection code or null if eligible. */
    public String rejectionCode(Long userId, CardOfferInstrument card, Merchant merchant,
                                long amount, FundingSource funding, boolean checkBalanceAndVelocity) {
        if (!card.isActive()) return "CARD_INACTIVE";
        BankAccount bank = banks.findById(card.getBankId()).orElse(null);
        if (bank == null || !bank.isActive()) return "CARD_INACTIVE";
        if (bank.isMaintenanceMode()) return "BANK_MAINTENANCE";
        if (!merchantsOf(card).contains(merchant.name())) return "MERCHANT_NOT_ELIGIBLE";
        if (amount < card.getMinAmountPaise()) return "AMOUNT_BELOW_MIN";
        if (card.getMaxAmountPaise() > 0 && amount > card.getMaxAmountPaise()) return "AMOUNT_ABOVE_MAX";
        ZoneId ist = ZoneId.of("Asia/Kolkata");
        Instant dayStart = LocalDate.now(ist).atStartOfDay(ist).toInstant();
        Instant monthStart = LocalDate.now(ist).withDayOfMonth(1).atStartOfDay(ist).toInstant();
        List<TxStatus> counted = List.of(TxStatus.SUCCEEDED, TxStatus.OTP_PENDING);
        if (card.getDailyLimitPaise() > 0
                && txs.sumAmountForCardSince(card.getId(), counted, dayStart) + amount > card.getDailyLimitPaise()) {
            return "DAILY_LIMIT_EXCEEDED";
        }
        if (card.getMonthlyLimitPaise() > 0
                && txs.sumAmountForCardSince(card.getId(), counted, monthStart) + amount > card.getMonthlyLimitPaise()) {
            return "MONTHLY_LIMIT_EXCEEDED";
        }
        if (checkBalanceAndVelocity) {
            if (funding == FundingSource.WALLET
                    && ledgerService.userWallet(userId).getAvailablePaise() < amount + commissionPaise) {
                return "INSUFFICIENT_BALANCE";
            }
            if (txs.countByUserIdAndCreatedAtAfter(userId, Instant.now().minus(1, ChronoUnit.HOURS))
                    >= VELOCITY_LIMIT_PER_HOUR) {
                return "VELOCITY_LIMIT_EXCEEDED";
            }
        }
        return null;
    }

    public Long suggestAlternative(Long userId, CardOfferInstrument exclude, Merchant merchant,
                                   long amount, FundingSource funding) {
        return cards.findByActiveTrue().stream()
                .filter(c -> !c.getId().equals(exclude.getId()))
                .filter(c -> rejectionCode(userId, c, merchant, amount, funding, false) == null)
                .max(java.util.Comparator.comparingLong(c -> estimatedDiscount(c, amount)))
                .map(CardOfferInstrument::getId).orElse(null);
    }

    public static String messageFor(String code) {
        return switch (code) {
            case "CARD_INACTIVE" -> "This card offer is currently inactive.";
            case "BANK_MAINTENANCE" -> "The bank is under maintenance right now. Try another card or retry later.";
            case "MERCHANT_NOT_ELIGIBLE" -> "This card offer does not apply to the selected merchant.";
            case "AMOUNT_BELOW_MIN" -> "Amount is below the minimum for this offer.";
            case "AMOUNT_ABOVE_MAX" -> "Amount is above the maximum for this offer.";
            case "DAILY_LIMIT_EXCEEDED" -> "This card's remaining daily limit is too low for this amount.";
            case "MONTHLY_LIMIT_EXCEEDED" -> "This card's remaining monthly limit is too low for this amount.";
            case "INSUFFICIENT_BALANCE" -> "Wallet balance is less than amount + ₹5 commission. Add money or pay via UPI.";
            case "VELOCITY_LIMIT_EXCEEDED" -> "Too many transactions in the last hour. Please wait and retry.";
            default -> "Pre-check failed: " + code;
        };
    }

    public static Merchant parseMerchant(String s) {
        try { return Merchant.valueOf(s.trim().toUpperCase()); }
        catch (Exception e) { throw ApiException.badRequest("INVALID_MERCHANT", "Merchant must be AMAZON or FLIPKART"); }
    }
    public static FundingSource parseFunding(String s) {
        if (s == null || s.isBlank()) return FundingSource.WALLET;
        try { return FundingSource.valueOf(s.trim().toUpperCase()); }
        catch (Exception e) { throw ApiException.badRequest("INVALID_FUNDING_SOURCE", "Funding source must be WALLET or UPI"); }
    }
}
