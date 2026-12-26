package com.cardpool.controller;

import com.cardpool.common.ApiException;
import com.cardpool.domain.*;
import com.cardpool.dto.Dtos;
import com.cardpool.repository.SupportTicketRepository;
import com.cardpool.security.SecurityFilters;
import com.cardpool.service.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

public final class Controllers {
    private Controllers() {}

    @RestController
    @RequestMapping("/api/v1/auth")
    public static class AuthController {
        private final AuthService auth;
        public AuthController(AuthService auth) { this.auth = auth; }
        @PostMapping("/register")
        public ResponseEntity<Dtos.RegisterResponse> register(@Valid @RequestBody Dtos.RegisterRequest req) {
            return ResponseEntity.status(HttpStatus.CREATED).body(auth.register(req));
        }
        @PostMapping("/login")
        public Dtos.AuthResponse login(@Valid @RequestBody Dtos.LoginRequest req) { return auth.login(req); }
        @PostMapping("/refresh")
        public Dtos.AuthResponse refresh(@Valid @RequestBody Dtos.RefreshRequest req) { return auth.refresh(req); }
        @PostMapping("/logout")
        public ResponseEntity<Void> logout(@Valid @RequestBody Dtos.RefreshRequest req) {
            auth.logout(req); return ResponseEntity.noContent().build();
        }
    }

    @RestController
    @RequestMapping("/api/v1/wallet")
    public static class WalletController {
        private final WalletAndAdminService.WalletService wallet;
        public WalletController(WalletAndAdminService.WalletService wallet) { this.wallet = wallet; }
        @GetMapping("/balance")
        public Dtos.BalanceResponse balance() { return wallet.balance(SecurityFilters.currentUser().userId()); }
        @PostMapping("/topup/initiate")
        public Dtos.TopupResponse initiate(@Valid @RequestBody Dtos.TopupInitiateRequest req) {
            return wallet.initiateTopup(SecurityFilters.currentUser().userId(), req);
        }
        @PostMapping("/topup/webhook")
        public ResponseEntity<String> webhook(@RequestBody String rawBody,
                                              @RequestHeader(value = "X-CardPool-Signature", required = false) String signature) {
            wallet.handleWebhook(rawBody, signature);
            return ResponseEntity.ok("{\"status\":\"ok\"}");
        }
        @PostMapping("/topup/{topupId}/sandbox-confirm")
        public Dtos.TopupResponse sandboxConfirm(@PathVariable Long topupId) {
            return wallet.sandboxConfirm(SecurityFilters.currentUser().userId(), topupId);
        }
        @GetMapping("/ledger")
        public List<Dtos.LedgerEntryResponse> ledger(@RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "50") int size) {
            return wallet.ledger(SecurityFilters.currentUser().userId(), page, size);
        }
    }

    @RestController
    @RequestMapping("/api/v1/cards")
    public static class CardsController {
        private final WalletAndAdminService.AdminService admin;
        public CardsController(WalletAndAdminService.AdminService admin) { this.admin = admin; }
        @GetMapping("/offers")
        public List<Dtos.CardOfferResponse> offers(@RequestParam(required = false) String bank,
                                                   @RequestParam(required = false) String network,
                                                   @RequestParam(required = false) String cardType,
                                                   @RequestParam(required = false) String merchant,
                                                   @RequestParam(required = false) Long amountPaise) {
            return admin.offers(bank, network, cardType, merchant, amountPaise);
        }
    }

    @RestController
    @RequestMapping("/api/v1/transactions")
    public static class TransactionsController {
        private final CardPreCheckService precheck;
        private final TransactionService transactions;
        public TransactionsController(CardPreCheckService precheck, TransactionService transactions) {
            this.precheck = precheck; this.transactions = transactions;
        }
        @PostMapping("/precheck")
        public Dtos.PreCheckResponse precheck(@Valid @RequestBody Dtos.PreCheckRequest req) {
            return precheck.precheck(SecurityFilters.currentUser().userId(), req);
        }
        @PostMapping("/initiate")
        public ResponseEntity<Dtos.TransactionResponse> initiate(
                @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                @Valid @RequestBody Dtos.InitiateRequest req) {
            return ResponseEntity.status(HttpStatus.CREATED).body(
                    transactions.initiate(SecurityFilters.currentUser().userId(), idempotencyKey, req));
        }
        @PostMapping("/otp/verify")
        public Dtos.TransactionResponse verifyOtp(@Valid @RequestBody Dtos.OtpVerifyRequest req) {
            return transactions.verifyOtp(SecurityFilters.currentUser().userId(), req);
        }
        @GetMapping("/status/{id}")
        public Dtos.TransactionResponse status(@PathVariable Long id) {
            return transactions.status(SecurityFilters.currentUser().userId(), id);
        }
        @PostMapping("/cancel")
        public Dtos.TransactionResponse cancel(@Valid @RequestBody Dtos.CancelRequest req) {
            return transactions.cancel(SecurityFilters.currentUser().userId(), req.transactionId());
        }
    }

    @RestController
    @RequestMapping("/api/v1/support")
    public static class SupportController {
        private final SupportTicketRepository tickets;
        private final SupportAgentService supportAgent;
        public SupportController(SupportTicketRepository tickets, SupportAgentService supportAgent) {
            this.tickets = tickets; this.supportAgent = supportAgent;
        }
        @GetMapping("/tickets")
        public List<Dtos.TicketResponse> tickets() {
            var user = SecurityFilters.currentUser();
            List<SupportTicket> list = ("ADMIN".equals(user.role()) || "SUPPORT_AGENT".equals(user.role()))
                    ? tickets.findAllByOrderByIdDesc()
                    : tickets.findByUserIdOrderByIdDesc(user.userId());
            return list.stream().map(t -> new Dtos.TicketResponse(t.getId(), t.getUserId(),
                    t.getTransactionId(), t.getCategory(), t.getSummary(), t.getStatus().name(),
                    t.getResolution(), t.getCreatedAt().toString())).toList();
        }
        @PostMapping("/auto-resolve/{txId}")
        public Dtos.AutoResolveResponse autoResolve(@PathVariable Long txId,
                                                    @RequestBody(required = false) Dtos.AutoResolveRequest req) {
            return supportAgent.autoResolve(SecurityFilters.currentUser().userId(), txId,
                    req == null ? "REFUND" : req.action());
        }
    }

    @RestController
    @RequestMapping("/api/v1/admin")
    public static class AdminController {
        private final WalletAndAdminService.AdminService admin;
        public AdminController(WalletAndAdminService.AdminService admin) { this.admin = admin; }
        private String actor() { return SecurityFilters.currentUser().email(); }

        @GetMapping("/banks") public List<Dtos.BankResponse> banks() { return admin.listBanks(); }
        @PostMapping("/banks")
        public ResponseEntity<Dtos.BankResponse> createBank(@Valid @RequestBody Dtos.BankRequest req) {
            return ResponseEntity.status(HttpStatus.CREATED).body(admin.createBank(actor(), req));
        }
        @PutMapping("/banks/{id}")
        public Dtos.BankResponse updateBank(@PathVariable Long id, @Valid @RequestBody Dtos.BankRequest req) {
            return admin.updateBank(actor(), id, req);
        }
        @GetMapping("/cards") public List<Dtos.CardOfferResponse> cards() { return admin.listAllCards(); }
        @PostMapping("/cards")
        public ResponseEntity<Dtos.CardOfferResponse> createCard(@Valid @RequestBody Dtos.CardRequest req) {
            return ResponseEntity.status(HttpStatus.CREATED).body(admin.createCard(actor(), req));
        }
        @PutMapping("/cards/{id}")
        public Dtos.CardOfferResponse updateCard(@PathVariable Long id, @Valid @RequestBody Dtos.CardRequest req) {
            return admin.updateCard(actor(), id, req);
        }
        @PostMapping("/wallet/topup")
        public Dtos.BalanceResponse topup(@Valid @RequestBody Dtos.AdminTopupRequest req) {
            return admin.adminTopup(actor(), req);
        }
        @GetMapping("/wallet/ledger")
        public List<Dtos.LedgerEntryResponse> ledger(@RequestParam String email) { return admin.adminLedger(email); }
        @GetMapping("/dashboard/metrics")
        public Dtos.MetricsResponse metrics() { return admin.metrics(); }
    }

    @RestControllerAdvice
    public static class GlobalExceptionHandler {
        @ExceptionHandler(ApiException.class)
        public ResponseEntity<Dtos.ErrorResponse> api(ApiException e) {
            return ResponseEntity.status(e.getStatus()).body(new Dtos.ErrorResponse(e.getCode(), e.getMessage()));
        }
        @ExceptionHandler(org.springframework.web.bind.MethodArgumentNotValidException.class)
        public ResponseEntity<Dtos.ErrorResponse> validation(
                org.springframework.web.bind.MethodArgumentNotValidException e) {
            String msg = e.getBindingResult().getFieldErrors().stream().findFirst()
                    .map(f -> f.getField() + ": " + f.getDefaultMessage()).orElse("Validation failed");
            return ResponseEntity.badRequest().body(new Dtos.ErrorResponse("VALIDATION_FAILED", msg));
        }
        @ExceptionHandler(IllegalArgumentException.class)
        public ResponseEntity<Dtos.ErrorResponse> illegal(IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(new Dtos.ErrorResponse("BAD_REQUEST", e.getMessage()));
        }
    }
}
