package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="wallet_account")
public class WalletAccount {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    private Long ownerId;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private WalletType type;
    private long availablePaise;
    private long heldPaise;
    @Version
    private Long version;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public WalletAccount() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getOwnerId(){ return ownerId; }
    public void setOwnerId(Long v){ this.ownerId=v; }
    public WalletType getType(){ return type; }
    public void setType(WalletType v){ this.type=v; }
    public long getAvailablePaise(){ return availablePaise; }
    public void setAvailablePaise(long v){ this.availablePaise=v; }
    public long getHeldPaise(){ return heldPaise; }
    public void setHeldPaise(long v){ this.heldPaise=v; }
    public Long getVersion(){ return version; }
    public void setVersion(Long v){ this.version=v; }
}
