package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="hold_transaction")
public class HoldTransaction {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private Long walletId;
    @Column(nullable=false, unique=true)
    private Long transactionId;
    @Column(nullable=false)
    private long amountPaise;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private HoldStatus status;
    private Instant expiresAt;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public HoldTransaction() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getWalletId(){ return walletId; }
    public void setWalletId(Long v){ this.walletId=v; }
    public Long getTransactionId(){ return transactionId; }
    public void setTransactionId(Long v){ this.transactionId=v; }
    public long getAmountPaise(){ return amountPaise; }
    public void setAmountPaise(long v){ this.amountPaise=v; }
    public HoldStatus getStatus(){ return status; }
    public void setStatus(HoldStatus v){ this.status=v; }
    public Instant getExpiresAt(){ return expiresAt; }
    public void setExpiresAt(Instant v){ this.expiresAt=v; }
}
