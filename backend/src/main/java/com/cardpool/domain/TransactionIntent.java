package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="transaction_intent", uniqueConstraints=@UniqueConstraint(columnNames={"user_id","idempotency_key"}))
public class TransactionIntent {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private Long userId;
    @Column(nullable=false)
    private Long cardId;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private Merchant merchant;
    @Column(nullable=false)
    private long amountPaise;
    @Column(nullable=false)
    private long commissionPaise;
    private long discountPaise;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private FundingSource fundingSource;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private TxStatus status;
    @Column(nullable=false)
    private String idempotencyKey;
    @Column(length=1000)
    private String failureReason;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public TransactionIntent() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getUserId(){ return userId; }
    public void setUserId(Long v){ this.userId=v; }
    public Long getCardId(){ return cardId; }
    public void setCardId(Long v){ this.cardId=v; }
    public Merchant getMerchant(){ return merchant; }
    public void setMerchant(Merchant v){ this.merchant=v; }
    public long getAmountPaise(){ return amountPaise; }
    public void setAmountPaise(long v){ this.amountPaise=v; }
    public long getCommissionPaise(){ return commissionPaise; }
    public void setCommissionPaise(long v){ this.commissionPaise=v; }
    public long getDiscountPaise(){ return discountPaise; }
    public void setDiscountPaise(long v){ this.discountPaise=v; }
    public FundingSource getFundingSource(){ return fundingSource; }
    public void setFundingSource(FundingSource v){ this.fundingSource=v; }
    public TxStatus getStatus(){ return status; }
    public void setStatus(TxStatus v){ this.status=v; }
    public String getIdempotencyKey(){ return idempotencyKey; }
    public void setIdempotencyKey(String v){ this.idempotencyKey=v; }
    public String getFailureReason(){ return failureReason; }
    public void setFailureReason(String v){ this.failureReason=v; }
}
