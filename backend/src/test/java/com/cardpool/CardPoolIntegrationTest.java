package com.cardpool;

import com.cardpool.domain.*;
import com.cardpool.repository.*;
import com.cardpool.security.JwtService;
import com.cardpool.service.TransactionService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CardPoolIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired CardOfferInstrumentRepository cards;
    @Autowired BankAccountRepository banks;
    @Autowired LedgerEntryRepository ledger;
    @Autowired SupportTicketRepository tickets;
    @Autowired OtpChallengeRepository otps;
    @Autowired UserAccountRepository users;
    @Autowired WalletAccountRepository wallets;
    @Autowired TransactionService transactionService;

    private String uniqEmail() { return "u" + UUID.randomUUID().toString().substring(0, 8) + "@test.local"; }

    private JsonNode json(MvcResult r) throws Exception {
        return mapper.readTree(r.getResponse().getContentAsString());
    }

    private String registerAndLogin(String email) throws Exception {
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Password@123\",\"fullName\":\"Test\"}"))
                .andExpect(status().isCreated());
        return login(email, "Password@123");
    }

    private String login(String email, String password) throws Exception {
        MvcResult r = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn();
        return json(r).get("accessToken").asText();
    }

    private void fund(String token, long paise) throws Exception {
        MvcResult r = mvc.perform(post("/api/v1/wallet/topup/initiate")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountPaise\":" + paise + ",\"method\":\"UPI\"}"))
                .andExpect(status().isOk()).andReturn();
        long topupId = json(r).get("topupId").asLong();
        mvc.perform(post("/api/v1/wallet/topup/" + topupId + "/sandbox-confirm")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    private long balance(String token) throws Exception {
        MvcResult r = mvc.perform(get("/api/v1/wallet/balance").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andReturn();
        return json(r).get("availablePaise").asLong();
    }

    private CardOfferInstrument card(String tokenId) {
        return cards.findAll().stream().filter(c -> c.getTokenId().equals(tokenId)).findFirst().orElseThrow();
    }

    private JsonNode initiate(String token, long cardId, long amount, String key) throws Exception {
        MvcResult r = mvc.perform(post("/api/v1/transactions/initiate")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardId\":" + cardId + ",\"merchant\":\"AMAZON\",\"amountPaise\":"
                                + amount + ",\"fundingSource\":\"WALLET\"}"))
                .andExpect(status().isCreated()).andReturn();
        return json(r);
    }

    @Test
    void happyPath_commissionExactly500_ledgerBalanced() throws Exception {
        String token = registerAndLogin(uniqEmail());
        fund(token, 1_000_000); // ₹10,000
        long platformBefore = wallets.findFirstByType(WalletType.PLATFORM_COMMISSION).orElseThrow().getAvailablePaise();
        JsonNode tx = initiate(token, card("tok_sandbox_hdfc_millennia").getId(), 100_000, UUID.randomUUID().toString());
        assertEquals("OTP_PENDING", tx.get("status").asText());
        assertEquals(1_000_000 - 100_500, balance(token)); // hold placed

        long txId = tx.get("transactionId").asLong();
        MvcResult r = mvc.perform(post("/api/v1/transactions/otp/verify")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"transactionId\":" + txId + ",\"otp\":\"123456\"}"))
                .andExpect(status().isOk()).andReturn();
        assertEquals("SUCCEEDED", json(r).get("status").asText());
        assertEquals(1_000_000 - 100_500, balance(token)); // debited amount + ₹5
        long platformAfter = wallets.findFirstByType(WalletType.PLATFORM_COMMISSION).orElseThrow().getAvailablePaise();
        assertEquals(500, platformAfter - platformBefore); // exactly ₹5 commission

        // Every ledger reference touched by this tx balances: debits == credits
        ledger.findAll().stream()
                .filter(e -> e.getReference().contains("-" + txId + "-"))
                .collect(java.util.stream.Collectors.groupingBy(LedgerEntry::getReference))
                .forEach((ref, entries) -> {
                    long debits = entries.stream().filter(e -> e.getDirection() == LedgerDirection.DEBIT)
                            .mapToLong(LedgerEntry::getAmountPaise).sum();
                    long credits = entries.stream().filter(e -> e.getDirection() == LedgerDirection.CREDIT)
                            .mapToLong(LedgerEntry::getAmountPaise).sum();
                    assertEquals(debits, credits, "Unbalanced ledger reference " + ref);
                });
    }

    @Test
    void idempotentInitiate_noDoubleHold_andConcurrentSafe() throws Exception {
        String email = uniqEmail();
        String token = registerAndLogin(email);
        fund(token, 500_000);
        long cardId = card("tok_sandbox_hdfc_millennia").getId();
        String key = UUID.randomUUID().toString();
        JsonNode first = initiate(token, cardId, 100_000, key);
        JsonNode second = initiate(token, cardId, 100_000, key); // duplicate submit
        assertEquals(first.get("transactionId").asLong(), second.get("transactionId").asLong());
        assertEquals(500_000 - 100_500, balance(token)); // held once only

        // Concurrent duplicate submits at service level (double-spend prevention)
        Long userId = users.findByEmail(email).orElseThrow().getId();
        String key2 = UUID.randomUUID().toString();
        var req = new com.cardpool.dto.Dtos.InitiateRequest(cardId, "AMAZON", 50_000L, "WALLET");
        ExecutorService pool = Executors.newFixedThreadPool(4);
        var futures = new java.util.ArrayList<Future<Long>>();
        for (int i = 0; i < 4; i++) {
            futures.add(pool.submit(() -> transactionService.initiate(userId, key2, req).transactionId()));
        }
        java.util.Set<Long> ids = new java.util.HashSet<>();
        for (var f : futures) ids.add(f.get(30, TimeUnit.SECONDS));
        pool.shutdown();
        assertEquals(1, ids.size(), "Concurrent duplicate initiate must create exactly one transaction");
        assertEquals(500_000 - 100_500 - 50_500, balance(token));
    }

    @Test
    void insufficientBalance_precheckAndInitiateRejected() throws Exception {
        String token = registerAndLogin(uniqEmail());
        fund(token, 10_000); // ₹100 only
        long cardId = card("tok_sandbox_hdfc_millennia").getId();
        MvcResult r = mvc.perform(post("/api/v1/transactions/precheck")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardId\":" + cardId + ",\"merchant\":\"AMAZON\",\"amountPaise\":100000,\"fundingSource\":\"WALLET\"}"))
                .andExpect(status().isOk()).andReturn();
        assertEquals("REJECTED", json(r).get("status").asText());
        assertEquals("INSUFFICIENT_BALANCE", json(r).get("code").asText());
        mvc.perform(post("/api/v1/transactions/initiate")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardId\":" + cardId + ",\"merchant\":\"AMAZON\",\"amountPaise\":100000,\"fundingSource\":\"WALLET\"}"))
                .andExpect(status().isUnprocessableEntity());
        assertEquals(10_000, balance(token)); // untouched
    }

    @Test
    void precheckRejections_maintenance_limit_merchant_minMax() throws Exception {
        String token = registerAndLogin(uniqEmail());
        fund(token, 5_000_000);
        // Bank maintenance (Axis)
        assertPrecheckCode(token, card("tok_sandbox_axis_flipkart").getId(), "FLIPKART", 100_000, "BANK_MAINTENANCE");
        // Daily limit (ICICI low-limit card, ₹1,000/day; amount ₹1,500)
        assertPrecheckCode(token, card("tok_sandbox_icici_coral").getId(), "AMAZON", 150_000, "DAILY_LIMIT_EXCEEDED");
        // Below min (HDFC min ₹500; amount ₹100)
        assertPrecheckCode(token, card("tok_sandbox_hdfc_millennia").getId(), "AMAZON", 10_000, "AMOUNT_BELOW_MIN");
        // Above max (SBI max ₹20,000; amount ₹25,000)
        assertPrecheckCode(token, card("tok_sandbox_sbi_rupay").getId(), "AMAZON", 2_500_000, "AMOUNT_ABOVE_MAX");
        // Merchant not eligible: custom AMAZON-only card used on FLIPKART
        CardOfferInstrument custom = new CardOfferInstrument();
        custom.setBankId(banks.findByCode("HDFC").orElseThrow().getId());
        custom.setDisplayName("Test Amazon Only"); custom.setTokenId("tok_test_amazon_only_" + UUID.randomUUID());
        custom.setMaskedPan("****-****-****-1111"); custom.setNetwork(CardNetwork.VISA);
        custom.setCardType(CardType.CREDIT); custom.setDiscountBasisPoints(500);
        custom.setMaxDiscountPaise(10_000); custom.setMinAmountPaise(1_000); custom.setMaxAmountPaise(1_000_000);
        custom.setDailyLimitPaise(1_000_000); custom.setMonthlyLimitPaise(5_000_000);
        custom.setMerchants("AMAZON"); custom.setActive(true);
        cards.save(custom);
        assertPrecheckCode(token, custom.getId(), "FLIPKART", 50_000, "MERCHANT_NOT_ELIGIBLE");
    }

    private void assertPrecheckCode(String token, long cardId, String merchant, long amount, String code) throws Exception {
        MvcResult r = mvc.perform(post("/api/v1/transactions/precheck")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"cardId\":" + cardId + ",\"merchant\":\"" + merchant
                                + "\",\"amountPaise\":" + amount + ",\"fundingSource\":\"WALLET\"}"))
                .andExpect(status().isOk()).andReturn();
        assertEquals("REJECTED", json(r).get("status").asText(), code);
        assertEquals(code, json(r).get("code").asText());
    }

    @Test
    void wrongOtp_holdReleased_ticketCreated_autoResolveRefund() throws Exception {
        String token = registerAndLogin(uniqEmail());
        fund(token, 500_000);
        JsonNode tx = initiate(token, card("tok_sandbox_hdfc_millennia").getId(), 100_000, UUID.randomUUID().toString());
        long txId = tx.get("transactionId").asLong();
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/v1/transactions/otp/verify")
                            .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"transactionId\":" + txId + ",\"otp\":\"000000\"}"))
                    .andExpect(status().isBadRequest());
        }
        MvcResult r = mvc.perform(post("/api/v1/transactions/otp/verify")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"transactionId\":" + txId + ",\"otp\":\"000000\"}"))
                .andExpect(status().isOk()).andReturn();
        assertEquals("FAILED", json(r).get("status").asText());
        assertEquals(500_000, balance(token)); // zero-loss: full hold released incl. ₹5
        assertTrue(tickets.findFirstByTransactionIdOrderByIdDesc(txId).isPresent(), "Support ticket auto-created");

        MvcResult resolve = mvc.perform(post("/api/v1/support/auto-resolve/" + txId)
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"action\":\"REFUND\"}"))
                .andExpect(status().isOk()).andReturn();
        assertTrue(json(resolve).get("message").asText().contains("Refund confirmed"));
        assertEquals(500_000, balance(token));
    }

    @Test
    void expiredOtp_timeout_holdReleased_ticketCreated() throws Exception {
        String token = registerAndLogin(uniqEmail());
        fund(token, 500_000);
        JsonNode tx = initiate(token, card("tok_sandbox_hdfc_millennia").getId(), 100_000, UUID.randomUUID().toString());
        long txId = tx.get("transactionId").asLong();
        OtpChallenge ch = otps.findTopByTransactionIdOrderByIdDesc(txId).orElseThrow();
        ch.setExpiresAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        otps.save(ch);
        MvcResult r = mvc.perform(post("/api/v1/transactions/otp/verify")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"transactionId\":" + txId + ",\"otp\":\"123456\"}"))
                .andExpect(status().isOk()).andReturn();
        assertEquals("TIMEOUT", json(r).get("status").asText());
        assertEquals(500_000, balance(token));
        assertTrue(tickets.findFirstByTransactionIdOrderByIdDesc(txId).isPresent());
    }

    @Test
    void issuerDecline_failed_holdReleased_ticketCreated() throws Exception {
        String token = registerAndLogin(uniqEmail());
        fund(token, 500_000);
        JsonNode tx = initiate(token, card("tok_sandbox_decline_demo").getId(), 100_000, UUID.randomUUID().toString());
        long txId = tx.get("transactionId").asLong();
        MvcResult r = mvc.perform(post("/api/v1/transactions/otp/verify")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"transactionId\":" + txId + ",\"otp\":\"123456\"}"))
                .andExpect(status().isOk()).andReturn();
        assertEquals("FAILED", json(r).get("status").asText());
        assertEquals(500_000, balance(token));
        assertTrue(tickets.findFirstByTransactionIdOrderByIdDesc(txId).isPresent());
    }

    @Test
    void rbac_userForbiddenFromAdmin_adminAndSupportAllowed() throws Exception {
        String userToken = registerAndLogin(uniqEmail());
        mvc.perform(get("/api/v1/admin/dashboard/metrics").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/banks").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());
        String adminToken = login("admin@cardpool.local", "Admin@123");
        mvc.perform(get("/api/v1/admin/dashboard/metrics").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/banks").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        String supportToken = login("support@cardpool.local", "Support@123");
        mvc.perform(get("/api/v1/admin/dashboard/metrics").header("Authorization", "Bearer " + supportToken))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/admin/banks").header("Authorization", "Bearer " + supportToken))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/wallet/balance")).andExpect(status().isUnauthorized());
    }

    @Test
    void webhook_hmacVerified_badSignatureRejected_replayIdempotent() throws Exception {
        String token = registerAndLogin(uniqEmail());
        MvcResult r = mvc.perform(post("/api/v1/wallet/topup/initiate")
                        .header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amountPaise\":200000,\"method\":\"UPI\"}"))
                .andExpect(status().isOk()).andReturn();
        String orderId = json(r).get("gatewayOrderId").asText();
        String body = "{\"gatewayOrderId\":\"" + orderId + "\",\"status\":\"SUCCESS\"}";
        mvc.perform(post("/api/v1/wallet/topup/webhook").contentType(MediaType.APPLICATION_JSON)
                        .header("X-CardPool-Signature", "deadbeef").content(body))
                .andExpect(status().isUnauthorized());
        assertEquals(0, balance(token));
        String sig = JwtService.hmacSha256Hex("test-webhook-secret", body);
        mvc.perform(post("/api/v1/wallet/topup/webhook").contentType(MediaType.APPLICATION_JSON)
                        .header("X-CardPool-Signature", sig).content(body))
                .andExpect(status().isOk());
        assertEquals(200_000, balance(token));
        mvc.perform(post("/api/v1/wallet/topup/webhook").contentType(MediaType.APPLICATION_JSON)
                        .header("X-CardPool-Signature", sig).content(body))
                .andExpect(status().isOk());
        assertEquals(200_000, balance(token)); // replay does not double-credit
    }

    @Test
    void auth_refreshRotationAndLogout() throws Exception {
        String email = uniqEmail();
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Password@123\"}"))
                .andExpect(status().isCreated());
        MvcResult login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"Password@123\"}"))
                .andExpect(status().isOk()).andReturn();
        String refresh1 = json(login).get("refreshToken").asText();
        MvcResult refreshed = mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh1 + "\"}"))
                .andExpect(status().isOk()).andReturn();
        String refresh2 = json(refreshed).get("refreshToken").asText();
        assertNotEquals(refresh1, refresh2);
        // Old refresh token is revoked after rotation
        mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh1 + "\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/logout").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh2 + "\"}"))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/v1/auth/refresh").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh2 + "\"}"))
                .andExpect(status().isUnauthorized());
    }
}
