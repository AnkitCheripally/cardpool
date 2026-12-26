package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="support_ticket")
public class SupportTicket {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private Long userId;
    private Long transactionId;
    private String category;
    @Column(length=2000)
    private String summary;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private TicketStatus status;
    @Column(length=2000)
    private String resolution;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public SupportTicket() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getUserId(){ return userId; }
    public void setUserId(Long v){ this.userId=v; }
    public Long getTransactionId(){ return transactionId; }
    public void setTransactionId(Long v){ this.transactionId=v; }
    public String getCategory(){ return category; }
    public void setCategory(String v){ this.category=v; }
    public String getSummary(){ return summary; }
    public void setSummary(String v){ this.summary=v; }
    public TicketStatus getStatus(){ return status; }
    public void setStatus(TicketStatus v){ this.status=v; }
    public String getResolution(){ return resolution; }
    public void setResolution(String v){ this.resolution=v; }
}
