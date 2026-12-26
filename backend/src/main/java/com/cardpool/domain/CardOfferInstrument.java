package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="card_offer_instrument")
public class CardOfferInstrument {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private Long bankId;
    @Column(nullable=false)
    private String displayName;
    @Column(nullable=false, unique=true)
    private String tokenId;
    @Column(nullable=false)
    private String maskedPan;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private CardNetwork network;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private CardType cardType;
    private int discountBasisPoints;
    private long maxDiscountPaise;
    private long minAmountPaise;
    private long maxAmountPaise;
    private long dailyLimitPaise;
    private long monthlyLimitPaise;
    private String merchants;
    private boolean active;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public CardOfferInstrument() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getBankId(){ return bankId; }
    public void setBankId(Long v){ this.bankId=v; }
    public String getDisplayName(){ return displayName; }
    public void setDisplayName(String v){ this.displayName=v; }
    public String getTokenId(){ return tokenId; }
    public void setTokenId(String v){ this.tokenId=v; }
    public String getMaskedPan(){ return maskedPan; }
    public void setMaskedPan(String v){ this.maskedPan=v; }
    public CardNetwork getNetwork(){ return network; }
    public void setNetwork(CardNetwork v){ this.network=v; }
    public CardType getCardType(){ return cardType; }
    public void setCardType(CardType v){ this.cardType=v; }
    public int getDiscountBasisPoints(){ return discountBasisPoints; }
    public void setDiscountBasisPoints(int v){ this.discountBasisPoints=v; }
    public long getMaxDiscountPaise(){ return maxDiscountPaise; }
    public void setMaxDiscountPaise(long v){ this.maxDiscountPaise=v; }
    public long getMinAmountPaise(){ return minAmountPaise; }
    public void setMinAmountPaise(long v){ this.minAmountPaise=v; }
    public long getMaxAmountPaise(){ return maxAmountPaise; }
    public void setMaxAmountPaise(long v){ this.maxAmountPaise=v; }
    public long getDailyLimitPaise(){ return dailyLimitPaise; }
    public void setDailyLimitPaise(long v){ this.dailyLimitPaise=v; }
    public long getMonthlyLimitPaise(){ return monthlyLimitPaise; }
    public void setMonthlyLimitPaise(long v){ this.monthlyLimitPaise=v; }
    public String getMerchants(){ return merchants; }
    public void setMerchants(String v){ this.merchants=v; }
    public boolean getActive(){ return active; }
    public boolean isActive(){ return active; }
    public void setActive(boolean v){ this.active=v; }
}
