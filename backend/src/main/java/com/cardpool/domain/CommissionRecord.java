package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="commission_record")
public class CommissionRecord {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false, unique=true)
    private Long transactionId;
    @Column(nullable=false)
    private long amountPaise;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public CommissionRecord() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getTransactionId(){ return transactionId; }
    public void setTransactionId(Long v){ this.transactionId=v; }
    public long getAmountPaise(){ return amountPaise; }
    public void setAmountPaise(long v){ this.amountPaise=v; }
}
