package com.cardpool.dto;

import jakarta.validation.constraints.*;
import java.util.List;

public final class Dtos {
    private Dtos() {}

    public record RegisterRequest(@Email @NotBlank String email,
                                  @NotBlank @Size(min = 8, max = 128) String password,
                                  String fullName) {}
    public record LoginRequest(@Email @NotBlank String email, @NotBlank String password) {}
    public record RefreshRequest(@NotBlank String refreshToken) {}
    public record AuthResponse(String accessToken, String refreshToken, String role, String email, Long userId) {}
    public record RegisterResponse(Long userId, String email, String role) {}

    public record BalanceResponse(long availablePaise, long heldPaise, String currency) {}
    public record TopupInitiateRequest(@Positive long amountPaise, String method) {}
    public record TopupResponse(Long topupId, String status, String gatewayOrderId, long amountPaise, boolean sandbox) {}
    public record LedgerEntryResponse(Long id, String reference, Long walletId, String direction,
                                      String bucket, String entryType, long amountPaise,
                                      String description, String createdAt) {}

    public record CardOfferResponse(Long id, Long bankId, String bankName, String displayName,
                                    String tokenId, String maskedPan, String network, String cardType,
                                    int discountBasisPoints, long maxDiscountPaise,
                                    long minAmountPaise, long maxAmountPaise,
                                    long dailyLimitPaise, long monthlyLimitPaise,
                                    List<String> merchants, boolean active, boolean bankMaintenance,
                                    long estimatedDiscountPaise, long commissionPaise) {}

    public record PreCheckRequest(@NotNull Long cardId, @NotBlank String merchant,
                                  @Positive long amountPaise, String fundingSource) {}
    public record PreCheckResponse(String status, String code, String message,
                                   long estimatedDiscountPaise, long commissionPaise,
                                   long totalPayablePaise, Long suggestedCardId) {}

    public record InitiateRequest(@NotNull Long cardId, @NotBlank String merchant,
                                  @Positive long amountPaise, String fundingSource) {}
    public record TransactionResponse(Long transactionId, String status, Long cardId, String merchant,
                                      long amountPaise, long commissionPaise, long discountPaise,
                                      String fundingSource, String failureReason, String createdAt) {}
    public record OtpVerifyRequest(@NotNull Long transactionId, @NotBlank String otp) {}
    public record CancelRequest(@NotNull Long transactionId) {}

    public record TicketResponse(Long id, Long userId, Long transactionId, String category,
                                 String summary, String status, String resolution, String createdAt) {}
    public record AutoResolveRequest(String action) {}
    public record AutoResolveResponse(Long transactionId, String transactionStatus, String classification,
                                      boolean holdReleased, Long ticketId, Long suggestedCardId, String message) {}

    public record BankRequest(@NotBlank String name, @NotBlank String code,
                              Boolean maintenanceMode, Boolean active) {}
    public record BankResponse(Long id, String name, String code, boolean maintenanceMode, boolean active) {}
    public record CardRequest(@NotNull Long bankId, @NotBlank String displayName,
                              @NotBlank String tokenId, @NotBlank String maskedPan,
                              @NotBlank String network, @NotBlank String cardType,
                              int discountBasisPoints, long maxDiscountPaise,
                              long minAmountPaise, long maxAmountPaise,
                              long dailyLimitPaise, long monthlyLimitPaise,
                              List<String> merchants, Boolean active) {}
    public record AdminTopupRequest(@Email @NotBlank String email, @Positive long amountPaise, String reason) {}
    public record MetricsResponse(long totalVolumePaise, long totalCommissionPaise,
                                  long succeededCount, long failedCount, double successRatePercent,
                                  long activeHolds, long stuckOrFailedCount, long openTickets) {}
    public record ErrorResponse(String code, String message) {}
}
