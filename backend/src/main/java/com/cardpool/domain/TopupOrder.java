package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="topup_order")
public class TopupOrder {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private Long userId;
    @Column(nullable=false)
    private long amountPaise;
    private String method;
    @Column(nullable=false, unique=true)
    private String gatewayOrderId;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private TopupStatus status;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public TopupOrder() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getUserId(){ return userId; }
    public void setUserId(Long v){ this.userId=v; }
    public long getAmountPaise(){ return amountPaise; }
    public void setAmountPaise(long v){ this.amountPaise=v; }
    public String getMethod(){ return method; }
    public void setMethod(String v){ this.method=v; }
    public String getGatewayOrderId(){ return gatewayOrderId; }
    public void setGatewayOrderId(String v){ this.gatewayOrderId=v; }
    public TopupStatus getStatus(){ return status; }
    public void setStatus(TopupStatus v){ this.status=v; }
}
