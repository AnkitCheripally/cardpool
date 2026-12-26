package com.cardpool.service;

import com.cardpool.adapter.Adapters;
import com.cardpool.common.ApiException;
import com.cardpool.domain.*;
import com.cardpool.dto.Dtos;
import com.cardpool.repository.*;
import com.cardpool.security.JwtService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * Checkout engine: pre-check -> HOLD (amount + ₹5) -> OTP -> settle or
 * release + support agent. Idempotent initiate via (user, Idempotency-Key).
 */
@Service
public class TransactionService {
    public static final int OTP_MAX_ATTEMPTS = 3;
    public static final long OTP_TTL_MINUTES = 5;

    private final TransactionIntentRepository txs;
    private final CardOfferInstrumentRepository cards;
    private final OtpChallengeRepository otps;
    private final CommissionRecordRepository commissions;
    private final CardPreCheckService precheck;
    private final LedgerService ledgerService;
    private final SupportAgentService supportAgent;
    private final Adapters.BankPreCheckAdapter bankAdapter;
    private final SupportServices.LockService locks;
    private final SupportServices.AuditService audit;
    private final OtpAttemptRecorder attemptRecorder;
    private final TransactionTemplate txTemplate;

    public TransactionService(TransactionIntentRepository txs, CardOfferInstrumentRepository cards,
                              OtpChallengeRepository otps, CommissionRecordRepository commissions,
                              CardPreCheckService precheck, LedgerService ledgerService,
                              SupportAgentService supportAgent, Adapters.BankPreCheckAdapter bankAdapter,
                              SupportServices.LockService locks, SupportServices.AuditService audit,
                              OtpAttemptRecorder attemptRecorder, PlatformTransactionManager txManager) {
        this.txs = txs; this.cards = cards; this.otps = otps; this.commissions = commissions;
        this.precheck = precheck; this.ledgerService = ledgerService; this.supportAgent = supportAgent;
        this.bankAdapter = bankAdapter; this.locks = locks; this.audit = audit;
        this.attemptRecorder = attemptRecorder;
        this.txTemplate = new TransactionTemplate(txManager);
    }

    public Dtos.TransactionResponse initiate(Long userId, String idempotencyKey, Dtos.InitiateRequest req) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw ApiException.badRequest("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required");
        }
        // Serialize duplicate submits for the same user+key AND commit inside
        // the lock, so a concurrent duplicate always sees the first row.
        // The DB unique constraint remains the backstop across instances.
        return locks.withLock("initiate:" + userId + ":" + idempotencyKey,
                () -> txTemplate.execute(status -> doInitiate(userId, idempotencyKey, req)));
    }

    private Dtos.TransactionResponse doInitiate(Long userId, String idempotencyKey, Dtos.InitiateRequest req) {
        var existing = txs.findByUserIdAndIdempotencyKey(userId, idempotencyKey);
        if (existing.isPresent()) return toResponse(existing.get()); // no double hold

        Dtos.PreCheckResponse pc = precheck.precheck(userId,
                new Dtos.PreCheckRequest(req.cardId(), req.merchant(), req.amountPaise(), req.fundingSource()));
        if (!"ELIGIBLE".equals(pc.status())) {
            throw ApiException.unprocessable(pc.code(), pc.message());
        }
        Merchant merchant = CardPreCheckService.parseMerchant(req.merchant());
        FundingSource funding = CardPreCheckService.parseFunding(req.fundingSource());
        long commission = precheck.commissionPaise();
        long total = req.amountPaise() + commission;

        if (funding == FundingSource.UPI) {
            // Sandbox: simulated instant UPI collect via the gateway adapter.
            // Production: aggregator UPI collect + verified webhook before hold.
            long shortfall = total - ledgerService.userWallet(userId).getAvailablePaise();
            if (shortfall > 0) {
                ledgerService.creditFromExternal(userId, shortfall, EntryType.UPI_COLLECT,
                        "UPI collect for checkout (sandbox-simulated)");
            }
        }

        CardOfferInstrument card = cards.findById(req.cardId()).orElseThrow(() -> ApiException.notFound("Card offer"));
        TransactionIntent tx = new TransactionIntent();
        tx.setUserId(userId); tx.setCardId(card.getId()); tx.setMerchant(merchant);
        tx.setAmountPaise(req.amountPaise()); tx.setCommissionPaise(commission);
        tx.setDiscountPaise(pc.estimatedDiscountPaise()); tx.setFundingSource(funding);
        tx.setStatus(TxStatus.OTP_PENDING); tx.setIdempotencyKey(idempotencyKey);
        txs.save(tx);

        ledgerService.placeHold(userId, tx.getId(), total);

        String otp = bankAdapter.issueOtpChallenge(card); // sandbox demo code; bank-delivered in prod
        OtpChallenge challenge = new OtpChallenge();
        challenge.setTransactionId(tx.getId());
        challenge.setSalt(UUID.randomUUID().toString());
        challenge.setOtpHash(JwtService.sha256Hex(challenge.getSalt() + ":" + otp)); // hash only
        challenge.setExpiresAt(Instant.now().plus(OTP_TTL_MINUTES, ChronoUnit.MINUTES));
        challenge.setAttempts(0); challenge.setStatus(OtpStatus.PENDING);
        otps.save(challenge);

        audit.log("user:" + userId, "TX_INITIATED", "TransactionIntent:" + tx.getId(),
                merchant + " amountPaise=" + req.amountPaise() + " commissionPaise=" + commission);
        return toResponse(tx);
    }

    @Transactional
    public Dtos.TransactionResponse verifyOtp(Long userId, Dtos.OtpVerifyRequest req) {
        TransactionIntent tx = ownedTx(userId, req.transactionId());
        if (tx.getStatus() != TxStatus.OTP_PENDING) {
            throw ApiException.conflict("TX_NOT_PENDING", "Transaction is " + tx.getStatus());
        }
        OtpChallenge challenge = otps.findTopByTransactionIdOrderByIdDesc(tx.getId())
                .orElseThrow(() -> ApiException.notFound("OTP challenge"));

        if (challenge.getExpiresAt().isBefore(Instant.now())) {
            challenge.setStatus(OtpStatus.EXPIRED); otps.save(challenge);
            return fail(tx, TxStatus.TIMEOUT, "OTP expired before verification");
        }
        String candidate = JwtService.sha256Hex(challenge.getSalt() + ":" + req.otp().trim());
        if (!candidate.equals(challenge.getOtpHash())) {
            // Persist attempt in a separate transaction: throwing here would
            // otherwise roll back the increment and allow unlimited guesses.
            int attempts = attemptRecorder.recordFailedAttempt(challenge.getId());
            if (attempts >= OTP_MAX_ATTEMPTS) {
                attemptRecorder.markFailed(challenge.getId());
                return fail(tx, TxStatus.FAILED, "OTP verification failed after " + OTP_MAX_ATTEMPTS + " attempts");
            }
            throw ApiException.badRequest("OTP_INCORRECT",
                    "Incorrect OTP. " + (OTP_MAX_ATTEMPTS - attempts) + " attempt(s) left.");
        }
        challenge.setStatus(OtpStatus.VERIFIED); otps.save(challenge);

        CardOfferInstrument card = cards.findById(tx.getCardId()).orElseThrow(() -> ApiException.notFound("Card offer"));
        var auth = bankAdapter.authorize(card, tx.getAmountPaise());
        if (!auth.approved()) {
            return fail(tx, TxStatus.FAILED, auth.reason());
        }
        ledgerService.convertHold(tx.getId(), tx.getAmountPaise(), tx.getCommissionPaise());
        CommissionRecord cr = new CommissionRecord();
        cr.setTransactionId(tx.getId()); cr.setAmountPaise(tx.getCommissionPaise());
        commissions.save(cr);
        tx.setStatus(TxStatus.SUCCEEDED); txs.save(tx);
        audit.log("user:" + userId, "TX_SUCCEEDED", "TransactionIntent:" + tx.getId(),
                "amountPaise=" + tx.getAmountPaise() + " commissionPaise=" + tx.getCommissionPaise());
        return toResponse(tx);
    }

    private Dtos.TransactionResponse fail(TransactionIntent tx, TxStatus status, String reason) {
        tx.setStatus(status); tx.setFailureReason(reason); txs.save(tx);
        ledgerService.releaseHold(tx.getId());
        supportAgent.handleFailure(tx);
        audit.log("system", "TX_" + status.name(), "TransactionIntent:" + tx.getId(), reason);
        return toResponse(tx);
    }

    @Transactional
    public Dtos.TransactionResponse cancel(Long userId, Long txId) {
        TransactionIntent tx = ownedTx(userId, txId);
        if (tx.getStatus() != TxStatus.OTP_PENDING && tx.getStatus() != TxStatus.CREATED) {
            throw ApiException.conflict("TX_NOT_CANCELLABLE", "Transaction is " + tx.getStatus());
        }
        tx.setStatus(TxStatus.CANCELLED); tx.setFailureReason("Cancelled by user"); txs.save(tx);
        ledgerService.releaseHold(tx.getId());
        audit.log("user:" + userId, "TX_CANCELLED", "TransactionIntent:" + tx.getId(), "Hold released");
        return toResponse(tx);
    }

    @Transactional(readOnly = true)
    public Dtos.TransactionResponse status(Long userId, Long txId) {
        return toResponse(ownedTx(userId, txId));
    }

    private TransactionIntent ownedTx(Long userId, Long txId) {
        TransactionIntent tx = txs.findById(txId).orElseThrow(() -> ApiException.notFound("Transaction"));
        if (!tx.getUserId().equals(userId)) throw ApiException.forbidden("Not your transaction");
        return tx;
    }

    public static Dtos.TransactionResponse toResponse(TransactionIntent tx) {
        return new Dtos.TransactionResponse(tx.getId(), tx.getStatus().name(), tx.getCardId(),
                tx.getMerchant().name(), tx.getAmountPaise(), tx.getCommissionPaise(),
                tx.getDiscountPaise(), tx.getFundingSource().name(), tx.getFailureReason(),
                tx.getCreatedAt().toString());
    }
}
