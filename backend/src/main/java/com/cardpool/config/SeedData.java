package com.cardpool.config;

import com.cardpool.domain.*;
import com.cardpool.repository.*;
import com.cardpool.service.AuthService;
import com.cardpool.service.LedgerService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sandbox/dev seed data ONLY (cardpool.sandbox.enabled=true). Idempotent.
 * Demo credentials are documented in the README and must never be used in
 * production. Cards are tokenized/masked references — no real card data.
 */
@Component
public class SeedData implements CommandLineRunner {
    private static final Logger log = LoggerFactory.getLogger(SeedData.class);
    private final boolean sandboxEnabled;
    private final UserAccountRepository users;
    private final WalletAccountRepository wallets;
    private final BankAccountRepository banks;
    private final CardOfferInstrumentRepository cards;
    private final AuthService auth;
    private final LedgerService ledger;

    public SeedData(@Value("${cardpool.sandbox.enabled:false}") boolean sandboxEnabled,
                    UserAccountRepository users, WalletAccountRepository wallets,
                    BankAccountRepository banks, CardOfferInstrumentRepository cards,
                    AuthService auth, LedgerService ledger) {
        this.sandboxEnabled = sandboxEnabled; this.users = users; this.wallets = wallets;
        this.banks = banks; this.cards = cards; this.auth = auth; this.ledger = ledger;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!sandboxEnabled) return;
        if (users.findByEmail("admin@cardpool.local").isPresent()) return; // idempotent
        log.warn("Seeding SANDBOX demo data (disable cardpool.sandbox.enabled in production)");

        for (WalletType type : new WalletType[]{WalletType.PLATFORM_COMMISSION,
                WalletType.MERCHANT_CLEARING, WalletType.EXTERNAL_CLEARING}) {
            WalletAccount w = new WalletAccount();
            w.setType(type); w.setAvailablePaise(0); w.setHeldPaise(0);
            wallets.save(w);
        }
        auth.createUser("admin@cardpool.local", "Admin@123", "Sandbox Admin", Role.ADMIN);
        auth.createUser("support@cardpool.local", "Support@123", "Sandbox Support", Role.SUPPORT_AGENT);
        UserAccount user = auth.createUser("user@cardpool.local", "User@12345", "Sandbox User", Role.USER);

        BankAccount hdfc = bank("HDFC Bank", "HDFC", false);
        BankAccount sbi = bank("State Bank of India", "SBI", false);
        BankAccount icici = bank("ICICI Bank", "ICICI", false);
        BankAccount axis = bank("Axis Bank", "AXIS", true); // maintenance demo

        card(hdfc, "HDFC Millennia Credit", "tok_sandbox_hdfc_millennia", "****-****-****-4821",
                CardNetwork.VISA, CardType.CREDIT, 1000, 50_000, 50_000, 5_000_000, 2_000_000, 10_000_000, "AMAZON,FLIPKART");
        card(sbi, "SBI RuPay Debit", "tok_sandbox_sbi_rupay", "****-****-****-9073",
                CardNetwork.RUPAY, CardType.DEBIT, 500, 25_000, 10_000, 2_000_000, 1_000_000, 5_000_000, "AMAZON,FLIPKART");
        // Low daily limit (₹1,000) for limit-rejection demos.
        card(icici, "ICICI Coral Credit (low limit)", "tok_sandbox_icici_coral", "****-****-****-2210",
                CardNetwork.MASTERCARD, CardType.CREDIT, 750, 30_000, 10_000, 5_000_000, 100_000, 500_000, "AMAZON,FLIPKART");
        // Bank in maintenance -> BANK_MAINTENANCE pre-check demo.
        card(axis, "Axis Flipkart Credit", "tok_sandbox_axis_flipkart", "****-****-****-6654",
                CardNetwork.MASTERCARD, CardType.CREDIT, 500, 40_000, 10_000, 5_000_000, 2_000_000, 10_000_000, "FLIPKART");
        // Issuer-decline demo (sandbox adapter declines tokens containing "decline").
        card(hdfc, "HDFC Decline Demo Credit", "tok_sandbox_decline_demo", "****-****-****-0007",
                CardNetwork.VISA, CardType.CREDIT, 1000, 50_000, 10_000, 5_000_000, 2_000_000, 10_000_000, "AMAZON,FLIPKART");

        // Fund sandbox user wallet ₹10,000 through the double-entry ledger.
        ledger.creditFromExternal(user.getId(), 1_000_000, EntryType.SEED_FUNDING, "Sandbox seed funding");
    }

    private BankAccount bank(String name, String code, boolean maintenance) {
        BankAccount b = new BankAccount();
        b.setName(name); b.setCode(code); b.setMaintenanceMode(maintenance); b.setActive(true);
        return banks.save(b);
    }

    private void card(BankAccount bank, String name, String token, String masked,
                      CardNetwork network, CardType type, int discountBps, long maxDiscount,
                      long min, long max, long daily, long monthly, String merchants) {
        CardOfferInstrument c = new CardOfferInstrument();
        c.setBankId(bank.getId()); c.setDisplayName(name); c.setTokenId(token); c.setMaskedPan(masked);
        c.setNetwork(network); c.setCardType(type); c.setDiscountBasisPoints(discountBps);
        c.setMaxDiscountPaise(maxDiscount); c.setMinAmountPaise(min); c.setMaxAmountPaise(max);
        c.setDailyLimitPaise(daily); c.setMonthlyLimitPaise(monthly);
        c.setMerchants(merchants); c.setActive(true);
        cards.save(c);
    }
}
