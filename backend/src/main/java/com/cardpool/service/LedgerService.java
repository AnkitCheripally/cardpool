package com.cardpool.service;

import com.cardpool.common.ApiException;
import com.cardpool.domain.*;
import com.cardpool.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * ACID double-entry ledger. Every balance change writes balanced
 * LedgerEntry rows (debits = credits per reference) in the same DB
 * transaction, under a pessimistic wallet row lock. No bare balance updates.
 */
@Service
public class LedgerService {
    private final WalletAccountRepository wallets;
    private final LedgerEntryRepository ledger;
    private final HoldTransactionRepository holds;

    public LedgerService(WalletAccountRepository wallets, LedgerEntryRepository ledger,
                         HoldTransactionRepository holds) {
        this.wallets = wallets; this.ledger = ledger; this.holds = holds;
    }

    public WalletAccount userWallet(Long userId) {
        return wallets.findByOwnerIdAndType(userId, WalletType.USER)
                .orElseThrow(() -> ApiException.notFound("Wallet"));
    }

    public WalletAccount systemWallet(WalletType type) {
        return wallets.findFirstByType(type)
                .orElseThrow(() -> new IllegalStateException("System wallet missing: " + type));
    }

    private void entry(String ref, Long walletId, LedgerDirection dir, LedgerBucket bucket,
                       EntryType type, long amount, String desc) {
        LedgerEntry e = new LedgerEntry();
        e.setReference(ref); e.setWalletId(walletId); e.setDirection(dir); e.setBucket(bucket);
        e.setEntryType(type); e.setAmountPaise(amount); e.setDescription(desc);
        ledger.save(e);
    }

    private WalletAccount locked(Long walletId) {
        return wallets.findByIdForUpdate(walletId).orElseThrow(() -> ApiException.notFound("Wallet"));
    }

    /** HOLD amount+fee: available -> held. Fails if insufficient (double-spend guard). */
    @Transactional
    public HoldTransaction placeHold(Long userId, Long transactionId, long totalPaise) {
        WalletAccount w = locked(userWallet(userId).getId());
        if (w.getAvailablePaise() < totalPaise) {
            throw ApiException.unprocessable("INSUFFICIENT_BALANCE",
                    "Wallet balance is less than amount + ₹5 commission");
        }
        String ref = "HOLD-" + transactionId + "-" + UUID.randomUUID().toString().substring(0, 8);
        w.setAvailablePaise(w.getAvailablePaise() - totalPaise);
        w.setHeldPaise(w.getHeldPaise() + totalPaise);
        wallets.save(w);
        entry(ref, w.getId(), LedgerDirection.DEBIT, LedgerBucket.AVAILABLE, EntryType.HOLD, totalPaise, "Hold for checkout");
        entry(ref, w.getId(), LedgerDirection.CREDIT, LedgerBucket.HELD, EntryType.HOLD, totalPaise, "Hold for checkout");
        HoldTransaction h = new HoldTransaction();
        h.setWalletId(w.getId()); h.setTransactionId(transactionId);
        h.setAmountPaise(totalPaise); h.setStatus(HoldStatus.ACTIVE);
        h.setExpiresAt(Instant.now().plus(15, ChronoUnit.MINUTES));
        return holds.save(h);
    }

    /** Success: held -> merchant clearing (amount) + platform commission (₹5). */
    @Transactional
    public void convertHold(Long transactionId, long amountPaise, long commissionPaise) {
        HoldTransaction h = holds.findByTransactionId(transactionId)
                .orElseThrow(() -> ApiException.notFound("Hold"));
        if (h.getStatus() != HoldStatus.ACTIVE) return; // idempotent
        WalletAccount user = locked(h.getWalletId());
        WalletAccount merchant = locked(systemWallet(WalletType.MERCHANT_CLEARING).getId());
        WalletAccount platform = locked(systemWallet(WalletType.PLATFORM_COMMISSION).getId());
        long total = amountPaise + commissionPaise;
        if (h.getAmountPaise() != total) throw new IllegalStateException("Hold amount mismatch");
        String ref = "SETTLE-" + transactionId + "-" + UUID.randomUUID().toString().substring(0, 8);
        user.setHeldPaise(user.getHeldPaise() - total); wallets.save(user);
        merchant.setAvailablePaise(merchant.getAvailablePaise() + amountPaise); wallets.save(merchant);
        platform.setAvailablePaise(platform.getAvailablePaise() + commissionPaise); wallets.save(platform);
        entry(ref, user.getId(), LedgerDirection.DEBIT, LedgerBucket.HELD, EntryType.HOLD_CONVERT, total, "Checkout settled");
        entry(ref, merchant.getId(), LedgerDirection.CREDIT, LedgerBucket.AVAILABLE, EntryType.MERCHANT_SETTLEMENT, amountPaise, "Merchant settlement");
        entry(ref, platform.getId(), LedgerDirection.CREDIT, LedgerBucket.AVAILABLE, EntryType.COMMISSION, commissionPaise, "Platform commission ₹5");
        h.setStatus(HoldStatus.CONVERTED); holds.save(h);
    }

    /** Failure/timeout/cancel: held -> available, full zero-loss release. Idempotent. */
    @Transactional
    public boolean releaseHold(Long transactionId) {
        var opt = holds.findByTransactionId(transactionId);
        if (opt.isEmpty() || opt.get().getStatus() != HoldStatus.ACTIVE) return false;
        HoldTransaction h = opt.get();
        WalletAccount user = locked(h.getWalletId());
        String ref = "RELEASE-" + transactionId + "-" + UUID.randomUUID().toString().substring(0, 8);
        user.setHeldPaise(user.getHeldPaise() - h.getAmountPaise());
        user.setAvailablePaise(user.getAvailablePaise() + h.getAmountPaise());
        wallets.save(user);
        entry(ref, user.getId(), LedgerDirection.DEBIT, LedgerBucket.HELD, EntryType.RELEASE_HOLD, h.getAmountPaise(), "Hold released");
        entry(ref, user.getId(), LedgerDirection.CREDIT, LedgerBucket.AVAILABLE, EntryType.RELEASE_HOLD, h.getAmountPaise(), "Hold released");
        h.setStatus(HoldStatus.RELEASED); holds.save(h);
        return true;
    }

    /** External money in (top-up / admin top-up / sandbox UPI collect / seed). */
    @Transactional
    public void creditFromExternal(Long userId, long amountPaise, EntryType type, String desc) {
        WalletAccount user = locked(userWallet(userId).getId());
        WalletAccount external = locked(systemWallet(WalletType.EXTERNAL_CLEARING).getId());
        String ref = type.name() + "-" + UUID.randomUUID().toString().substring(0, 12);
        external.setAvailablePaise(external.getAvailablePaise() - amountPaise); wallets.save(external);
        user.setAvailablePaise(user.getAvailablePaise() + amountPaise); wallets.save(user);
        entry(ref, external.getId(), LedgerDirection.DEBIT, LedgerBucket.AVAILABLE, type, amountPaise, desc);
        entry(ref, user.getId(), LedgerDirection.CREDIT, LedgerBucket.AVAILABLE, type, amountPaise, desc);
    }
}
