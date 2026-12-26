package com.cardpool.service;

import com.cardpool.adapter.Adapters;
import com.cardpool.common.ApiException;
import com.cardpool.domain.*;
import com.cardpool.dto.Dtos;
import com.cardpool.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Automated support agent: triggers on FAILED / TIMEOUT / MISMATCHED,
 * releases stuck holds safely, classifies the failure in plain English,
 * creates a tracked ticket, and offers 1-click refund/retry resolution.
 */
@Service
public class SupportAgentService {
    private final TransactionIntentRepository txs;
    private final SupportTicketRepository tickets;
    private final LedgerService ledgerService;
    private final CardPreCheckService precheck;
    private final CardOfferInstrumentRepository cards;
    private final Adapters.NotificationAdapter notifier;
    private final UserAccountRepository users;
    private final SupportServices.AuditService audit;

    public SupportAgentService(TransactionIntentRepository txs, SupportTicketRepository tickets,
                               LedgerService ledgerService, CardPreCheckService precheck,
                               CardOfferInstrumentRepository cards, Adapters.NotificationAdapter notifier,
                               UserAccountRepository users, SupportServices.AuditService audit) {
        this.txs = txs; this.tickets = tickets; this.ledgerService = ledgerService;
        this.precheck = precheck; this.cards = cards; this.notifier = notifier;
        this.users = users; this.audit = audit;
    }

    public static String classify(TransactionIntent tx) {
        String reason = tx.getFailureReason() == null ? "" : tx.getFailureReason();
        return switch (tx.getStatus()) {
            case TIMEOUT -> "The bank did not respond in time (OTP/session timeout). Your held money has been released in full.";
            case MISMATCHED -> "The amount confirmed by the bank did not match the checkout amount, so we stopped the payment and released your hold.";
            case FAILED -> reason.toLowerCase().contains("otp")
                    ? "OTP verification failed, so the payment was stopped and your held money was released in full."
                    : "The bank declined or could not complete this payment. Your held money has been released in full.";
            case CANCELLED -> "You cancelled this payment; the hold was released in full.";
            default -> "No failure detected for this transaction.";
        };
    }

    /** Idempotent: safe to call repeatedly for the same failed transaction. */
    @Transactional
    public SupportTicket handleFailure(TransactionIntent tx) {
        ledgerService.releaseHold(tx.getId()); // release stuck hold if still active
        var existing = tickets.findFirstByTransactionIdOrderByIdDesc(tx.getId());
        if (existing.isPresent()) return existing.get();
        SupportTicket t = new SupportTicket();
        t.setUserId(tx.getUserId()); t.setTransactionId(tx.getId());
        t.setCategory(tx.getStatus().name());
        t.setSummary(classify(tx) + (tx.getFailureReason() != null ? " Detail: " + tx.getFailureReason() : ""));
        t.setStatus(TicketStatus.OPEN);
        tickets.save(t);
        users.findById(tx.getUserId()).ifPresent(u ->
                notifier.notifyUser(u.getEmail(), "CardPool: payment issue resolved safely",
                        "Ticket #" + t.getId() + " created. Held funds released."));
        audit.log("support-agent", "SUPPORT_TICKET_CREATED", "TransactionIntent:" + tx.getId(),
                "Auto ticket " + t.getId() + " for " + tx.getStatus());
        return t;
    }

    @Transactional
    public Dtos.AutoResolveResponse autoResolve(Long userId, Long txId, String action) {
        TransactionIntent tx = txs.findById(txId).orElseThrow(() -> ApiException.notFound("Transaction"));
        if (!tx.getUserId().equals(userId)) throw ApiException.forbidden("Not your transaction");
        boolean released = ledgerService.releaseHold(tx.getId());
        SupportTicket ticket = null;
        if (List.of(TxStatus.FAILED, TxStatus.TIMEOUT, TxStatus.MISMATCHED, TxStatus.CANCELLED).contains(tx.getStatus())) {
            ticket = handleFailure(tx);
        }
        Long suggested = null;
        String message;
        if ("RETRY".equalsIgnoreCase(action == null ? "" : action)) {
            CardOfferInstrument current = cards.findById(tx.getCardId()).orElse(null);
            if (current != null) {
                suggested = precheck.suggestAlternative(userId, current, tx.getMerchant(),
                        tx.getAmountPaise(), tx.getFundingSource());
            }
            message = suggested != null
                    ? "Retry with the suggested next-best card. Your previous hold is fully released."
                    : "No alternative card is eligible right now. Your hold is fully released; retry later.";
            if (ticket != null) { ticket.setStatus(TicketStatus.IN_PROGRESS); ticket.setResolution(message); tickets.save(ticket); }
        } else { // REFUND (default): confirm zero-loss release
            message = "Refund confirmed: the full held amount (including the ₹5 commission) is back in your wallet. No commission was charged.";
            if (ticket != null) { ticket.setStatus(TicketStatus.RESOLVED); ticket.setResolution(message); tickets.save(ticket); }
        }
        return new Dtos.AutoResolveResponse(tx.getId(), tx.getStatus().name(), classify(tx),
                released || ticket != null, ticket == null ? null : ticket.getId(), suggested, message);
    }
}
