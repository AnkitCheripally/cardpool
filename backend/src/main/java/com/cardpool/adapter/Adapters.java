package com.cardpool.adapter;

import com.cardpool.domain.CardOfferInstrument;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Payment-rail abstraction. Production implementations plug in a licensed
 * aggregator (Razorpay/Cashfree) and bank APIs behind these interfaces.
 * CardPool itself never sees raw PAN/CVV; authorization happens on the
 * licensed partner's rails using tokenized card references.
 */
public final class Adapters {
    private Adapters() {}

    public interface PaymentGatewayAdapter {
        /** Create a top-up order with the aggregator; returns gateway order id. */
        String createTopupOrder(long amountPaise, String method);
        boolean isSandbox();
    }

    public interface BankPreCheckAdapter {
        boolean isBankReachable(Long bankId);
        /**
         * Ask the bank/aggregator to issue an OTP challenge for a tokenized
         * card. Returns the OTP value ONLY in sandbox so it can be hashed and
         * verified locally; in production the bank delivers it and CardPool
         * never receives the plaintext.
         */
        String issueOtpChallenge(CardOfferInstrument card);
        /** Authorize after OTP verification. Returns APPROVED or a decline reason. */
        AuthorizationResult authorize(CardOfferInstrument card, long amountPaise);
        record AuthorizationResult(boolean approved, String reason) {}
    }

    public interface NotificationAdapter {
        void notifyUser(String email, String subject, String body);
    }

    @Component
    public static class SandboxPaymentGatewayAdapter implements PaymentGatewayAdapter {
        @Value("${cardpool.sandbox.enabled:false}") private boolean sandbox;
        @Override public String createTopupOrder(long amountPaise, String method) {
            return "sandbox_order_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        }
        @Override public boolean isSandbox() { return sandbox; }
    }

    @Component
    public static class SandboxBankAdapter implements BankPreCheckAdapter {
        /** Documented sandbox demo OTP. Stored only as a salted hash; never logged. */
        public static final String SANDBOX_OTP = "123456";
        @Override public boolean isBankReachable(Long bankId) { return true; }
        @Override public String issueOtpChallenge(CardOfferInstrument card) { return SANDBOX_OTP; }
        @Override public AuthorizationResult authorize(CardOfferInstrument card, long amountPaise) {
            if (card.getTokenId() != null && card.getTokenId().contains("decline")) {
                return new AuthorizationResult(false, "Issuer declined the transaction (sandbox decline card)");
            }
            return new AuthorizationResult(true, "Approved (sandbox)");
        }
    }

    @Component
    public static class SandboxNotificationAdapter implements NotificationAdapter {
        private static final Logger log = LoggerFactory.getLogger(SandboxNotificationAdapter.class);
        @Override public void notifyUser(String email, String subject, String body) {
            // Never log OTPs or secrets; subject only.
            log.info("Notification to {}: {}", email, subject);
        }
    }
}
