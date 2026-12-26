package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="ledger_entry")
public class LedgerEntry {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private String reference;
    @Column(nullable=false)
    private Long walletId;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private LedgerDirection direction;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private LedgerBucket bucket;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private EntryType entryType;
    @Column(nullable=false)
    private long amountPaise;
    private String description;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public LedgerEntry() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public String getReference(){ return reference; }
    public void setReference(String v){ this.reference=v; }
    public Long getWalletId(){ return walletId; }
    public void setWalletId(Long v){ this.walletId=v; }
    public LedgerDirection getDirection(){ return direction; }
    public void setDirection(LedgerDirection v){ this.direction=v; }
    public LedgerBucket getBucket(){ return bucket; }
    public void setBucket(LedgerBucket v){ this.bucket=v; }
    public EntryType getEntryType(){ return entryType; }
    public void setEntryType(EntryType v){ this.entryType=v; }
    public long getAmountPaise(){ return amountPaise; }
    public void setAmountPaise(long v){ this.amountPaise=v; }
    public String getDescription(){ return description; }
    public void setDescription(String v){ this.description=v; }
}
