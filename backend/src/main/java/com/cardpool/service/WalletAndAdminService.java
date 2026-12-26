package com.cardpool.service;

import com.cardpool.adapter.Adapters;
import com.cardpool.common.ApiException;
import com.cardpool.domain.*;
import com.cardpool.dto.Dtos;
import com.cardpool.repository.*;
import com.cardpool.security.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

public final class WalletAndAdminService {
    private WalletAndAdminService() {}

    @Service
    public static class WalletService {
        private final LedgerService ledgerService;
        private final LedgerEntryRepository ledgerEntries;
        private final TopupOrderRepository topups;
        private final Adapters.PaymentGatewayAdapter gateway;
        private final SupportServices.AuditService audit;
        private final String webhookSecret;
        private final boolean sandboxEnabled;
        private final ObjectMapper mapper = new ObjectMapper();

        public WalletService(LedgerService ledgerService, LedgerEntryRepository ledgerEntries,
                             TopupOrderRepository topups, Adapters.PaymentGatewayAdapter gateway,
                             SupportServices.AuditService audit,
                             @Value("${cardpool.webhook.secret}") String webhookSecret,
                             @Value("${cardpool.sandbox.enabled:false}") boolean sandboxEnabled) {
            this.ledgerService = ledgerService; this.ledgerEntries = ledgerEntries;
            this.topups = topups; this.gateway = gateway; this.audit = audit;
            this.webhookSecret = webhookSecret; this.sandboxEnabled = sandboxEnabled;
        }

        @Transactional(readOnly = true)
        public Dtos.BalanceResponse balance(Long userId) {
            WalletAccount w = ledgerService.userWallet(userId);
            return new Dtos.BalanceResponse(w.getAvailablePaise(), w.getHeldPaise(), "INR");
        }

        @Transactional
        public Dtos.TopupResponse initiateTopup(Long userId, Dtos.TopupInitiateRequest req) {
            TopupOrder t = new TopupOrder();
            t.setUserId(userId); t.setAmountPaise(req.amountPaise());
            t.setMethod(req.method() == null ? "UPI" : req.method());
            t.setGatewayOrderId(gateway.createTopupOrder(req.amountPaise(), t.getMethod()));
            t.setStatus(TopupStatus.PENDING);
            topups.save(t);
            audit.log("user:" + userId, "TOPUP_INITIATED", "TopupOrder:" + t.getId(),
                    "amountPaise=" + req.amountPaise());
            return new Dtos.TopupResponse(t.getId(), t.getStatus().name(), t.getGatewayOrderId(),
                    t.getAmountPaise(), sandboxEnabled);
        }

        /** Signed gateway webhook. HMAC-SHA256 hex over raw body, constant-time compare. */
        @Transactional
        public void handleWebhook(String rawBody, String signature) {
            String expected = JwtService.hmacSha256Hex(webhookSecret, rawBody);
            if (signature == null || !MessageDigest.isEqual(
                    expected.getBytes(StandardCharsets.UTF_8),
                    signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8))) {
                throw ApiException.unauthorized("Invalid webhook signature");
            }
            try {
                JsonNode node = mapper.readTree(rawBody);
                String orderId = node.get("gatewayOrderId").asText();
                String status = node.has("status") ? node.get("status").asText() : "SUCCESS";
                TopupOrder t = topups.findByGatewayOrderId(orderId)
                        .orElseThrow(() -> ApiException.notFound("Top-up order"));
                if ("SUCCESS".equalsIgnoreCase(status)) confirmTopup(t);
                else if (t.getStatus() == TopupStatus.PENDING) { t.setStatus(TopupStatus.FAILED); topups.save(t); }
            } catch (ApiException e) { throw e; }
            catch (Exception e) { throw ApiException.badRequest("INVALID_WEBHOOK", "Malformed webhook payload"); }
        }

        /** Sandbox-only: simulate gateway success without exposing webhook secret to frontend. */
        @Transactional
        public Dtos.TopupResponse sandboxConfirm(Long userId, Long topupId) {
            if (!sandboxEnabled) throw ApiException.notFound("Endpoint");
            TopupOrder t = topups.findById(topupId).orElseThrow(() -> ApiException.notFound("Top-up order"));
            if (!t.getUserId().equals(userId)) throw ApiException.forbidden("Not your top-up");
            confirmTopup(t);
            return new Dtos.TopupResponse(t.getId(), t.getStatus().name(), t.getGatewayOrderId(),
                    t.getAmountPaise(), true);
        }

        private void confirmTopup(TopupOrder t) {
            if (t.getStatus() == TopupStatus.SUCCEEDED) return; // idempotent webhook replay
            t.setStatus(TopupStatus.SUCCEEDED); topups.save(t);
            ledgerService.creditFromExternal(t.getUserId(), t.getAmountPaise(), EntryType.TOPUP,
                    "Wallet top-up via " + t.getMethod());
            audit.log("gateway", "TOPUP_SUCCEEDED", "TopupOrder:" + t.getId(),
                    "amountPaise=" + t.getAmountPaise());
        }

        @Transactional(readOnly = true)
        public List<Dtos.LedgerEntryResponse> ledger(Long userId, int page, int size) {
            WalletAccount w = ledgerService.userWallet(userId);
            return ledgerEntries.findByWalletIdOrderByIdDesc(w.getId(), PageRequest.of(page, Math.min(size, 200)))
                    .map(WalletService::toResponse).getContent();
        }

        public static Dtos.LedgerEntryResponse toResponse(LedgerEntry e) {
            return new Dtos.LedgerEntryResponse(e.getId(), e.getReference(), e.getWalletId(),
                    e.getDirection().name(), e.getBucket().name(), e.getEntryType().name(),
                    e.getAmountPaise(), e.getDescription(), e.getCreatedAt().toString());
        }
    }

    @Service
    public static class AdminService {
        private final BankAccountRepository banks;
        private final CardOfferInstrumentRepository cards;
        private final UserAccountRepository users;
        private final LedgerService ledgerService;
        private final LedgerEntryRepository ledgerEntries;
        private final TransactionIntentRepository txs;
        private final CommissionRecordRepository commissions;
        private final HoldTransactionRepository holds;
        private final SupportTicketRepository tickets;
        private final CardPreCheckService precheck;
        private final SupportServices.AuditService audit;

        public AdminService(BankAccountRepository banks, CardOfferInstrumentRepository cards,
                            UserAccountRepository users, LedgerService ledgerService,
                            LedgerEntryRepository ledgerEntries, TransactionIntentRepository txs,
                            CommissionRecordRepository commissions, HoldTransactionRepository holds,
                            SupportTicketRepository tickets, CardPreCheckService precheck,
                            SupportServices.AuditService audit) {
            this.banks = banks; this.cards = cards; this.users = users;
            this.ledgerService = ledgerService; this.ledgerEntries = ledgerEntries;
            this.txs = txs; this.commissions = commissions; this.holds = holds;
            this.tickets = tickets; this.precheck = precheck; this.audit = audit;
        }

        public Dtos.BankResponse toBank(BankAccount b) {
            return new Dtos.BankResponse(b.getId(), b.getName(), b.getCode(), b.isMaintenanceMode(), b.isActive());
        }
        @Transactional(readOnly = true)
        public List<Dtos.BankResponse> listBanks() { return banks.findAll().stream().map(this::toBank).toList(); }

        @Transactional
        public Dtos.BankResponse createBank(String actor, Dtos.BankRequest req) {
            BankAccount b = new BankAccount();
            applyBank(b, req); banks.save(b);
            audit.log(actor, "ADMIN_BANK_CREATED", "BankAccount:" + b.getId(), b.getCode());
            return toBank(b);
        }
        @Transactional
        public Dtos.BankResponse updateBank(String actor, Long id, Dtos.BankRequest req) {
            BankAccount b = banks.findById(id).orElseThrow(() -> ApiException.notFound("Bank"));
            applyBank(b, req); banks.save(b);
            audit.log(actor, "ADMIN_BANK_UPDATED", "BankAccount:" + id,
                    "maintenance=" + b.isMaintenanceMode() + " active=" + b.isActive());
            return toBank(b);
        }
        private void applyBank(BankAccount b, Dtos.BankRequest req) {
            b.setName(req.name()); b.setCode(req.code().trim().toUpperCase());
            b.setMaintenanceMode(Boolean.TRUE.equals(req.maintenanceMode()));
            b.setActive(req.active() == null || req.active());
        }

        public Dtos.CardOfferResponse toCard(CardOfferInstrument c, Long amountPaise) {
            BankAccount bank = banks.findById(c.getBankId()).orElse(null);
            return new Dtos.CardOfferResponse(c.getId(), c.getBankId(),
                    bank == null ? "Unknown" : bank.getName(), c.getDisplayName(), c.getTokenId(),
                    c.getMaskedPan(), c.getNetwork().name(), c.getCardType().name(),
                    c.getDiscountBasisPoints(), c.getMaxDiscountPaise(), c.getMinAmountPaise(),
                    c.getMaxAmountPaise(), c.getDailyLimitPaise(), c.getMonthlyLimitPaise(),
                    CardPreCheckService.merchantsOf(c), c.isActive(),
                    bank != null && bank.isMaintenanceMode(),
                    amountPaise == null ? 0 : CardPreCheckService.estimatedDiscount(c, amountPaise),
                    precheck.commissionPaise());
        }

        @Transactional(readOnly = true)
        public List<Dtos.CardOfferResponse> listAllCards() {
            return cards.findAll().stream().map(c -> toCard(c, null)).toList();
        }

        @Transactional(readOnly = true)
        public List<Dtos.CardOfferResponse> offers(String bank, String network, String cardType,
                                                   String merchant, Long amountPaise) {
            return cards.findByActiveTrue().stream()
                    .filter(c -> bank == null || banks.findById(c.getBankId())
                            .map(b -> b.getCode().equalsIgnoreCase(bank) || b.getName().equalsIgnoreCase(bank)).orElse(false))
                    .filter(c -> network == null || c.getNetwork().name().equalsIgnoreCase(network))
                    .filter(c -> cardType == null || c.getCardType().name().equalsIgnoreCase(cardType))
                    .filter(c -> merchant == null || CardPreCheckService.merchantsOf(c).contains(merchant.toUpperCase()))
                    .map(c -> toCard(c, amountPaise)).toList();
        }

        @Transactional
        public Dtos.CardOfferResponse createCard(String actor, Dtos.CardRequest req) {
            validateMasked(req.maskedPan());
            CardOfferInstrument c = new CardOfferInstrument();
            applyCard(c, req); cards.save(c);
            audit.log(actor, "ADMIN_CARD_CREATED", "CardOfferInstrument:" + c.getId(), c.getTokenId());
            return toCard(c, null);
        }
        @Transactional
        public Dtos.CardOfferResponse updateCard(String actor, Long id, Dtos.CardRequest req) {
            validateMasked(req.maskedPan());
            CardOfferInstrument c = cards.findById(id).orElseThrow(() -> ApiException.notFound("Card offer"));
            applyCard(c, req); cards.save(c);
            audit.log(actor, "ADMIN_CARD_UPDATED", "CardOfferInstrument:" + id, "active=" + c.isActive());
            return toCard(c, null);
        }
        private void validateMasked(String maskedPan) {
            // Reject anything that looks like a raw PAN: only masked form is accepted.
            if (maskedPan == null || !maskedPan.matches("\\*{4}-\\*{4}-\\*{4}-\\d{4}")) {
                throw ApiException.badRequest("INVALID_MASKED_PAN",
                        "maskedPan must be like ****-****-****-1234. Raw card numbers are never accepted.");
            }
        }
        private void applyCard(CardOfferInstrument c, Dtos.CardRequest req) {
            banks.findById(req.bankId()).orElseThrow(() -> ApiException.notFound("Bank"));
            c.setBankId(req.bankId()); c.setDisplayName(req.displayName());
            c.setTokenId(req.tokenId()); c.setMaskedPan(req.maskedPan());
            c.setNetwork(CardNetwork.valueOf(req.network().trim().toUpperCase()));
            c.setCardType(CardType.valueOf(req.cardType().trim().toUpperCase()));
            c.setDiscountBasisPoints(req.discountBasisPoints());
            c.setMaxDiscountPaise(req.maxDiscountPaise());
            c.setMinAmountPaise(req.minAmountPaise()); c.setMaxAmountPaise(req.maxAmountPaise());
            c.setDailyLimitPaise(req.dailyLimitPaise()); c.setMonthlyLimitPaise(req.monthlyLimitPaise());
            c.setMerchants(req.merchants() == null ? "" : String.join(",", req.merchants()));
            c.setActive(req.active() == null || req.active());
        }

        @Transactional
        public Dtos.BalanceResponse adminTopup(String actor, Dtos.AdminTopupRequest req) {
            UserAccount u = users.findByEmail(req.email().trim().toLowerCase())
                    .orElseThrow(() -> ApiException.notFound("User"));
            ledgerService.creditFromExternal(u.getId(), req.amountPaise(), EntryType.ADMIN_TOPUP,
                    "Admin top-up" + (req.reason() == null ? "" : ": " + req.reason()));
            audit.log(actor, "ADMIN_WALLET_TOPUP", "UserAccount:" + u.getId(),
                    "amountPaise=" + req.amountPaise());
            WalletAccount w = ledgerService.userWallet(u.getId());
            return new Dtos.BalanceResponse(w.getAvailablePaise(), w.getHeldPaise(), "INR");
        }

        @Transactional(readOnly = true)
        public List<Dtos.LedgerEntryResponse> adminLedger(String email) {
            UserAccount u = users.findByEmail(email.trim().toLowerCase())
                    .orElseThrow(() -> ApiException.notFound("User"));
            WalletAccount w = ledgerService.userWallet(u.getId());
            return ledgerEntries.findByWalletIdOrderByIdDesc(w.getId()).stream()
                    .limit(200).map(WalletService::toResponse).toList();
        }

        @Transactional(readOnly = true)
        public Dtos.MetricsResponse metrics() {
            long succeeded = txs.countByStatus(TxStatus.SUCCEEDED);
            long failed = txs.countByStatus(TxStatus.FAILED) + txs.countByStatus(TxStatus.TIMEOUT)
                    + txs.countByStatus(TxStatus.MISMATCHED);
            long total = succeeded + failed;
            double rate = total == 0 ? 100.0 : Math.round(succeeded * 10000.0 / total) / 100.0;
            return new Dtos.MetricsResponse(
                    txs.sumAmountByStatus(TxStatus.SUCCEEDED),
                    commissions.totalCommissionPaise(),
                    succeeded, failed, rate,
                    holds.countByStatus(HoldStatus.ACTIVE),
                    failed,
                    tickets.countByStatus(TicketStatus.OPEN) + tickets.countByStatus(TicketStatus.IN_PROGRESS));
        }
    }
}
