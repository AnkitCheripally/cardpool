package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="otp_challenge")
public class OtpChallenge {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private Long transactionId;
    @Column(nullable=false)
    private String otpHash;
    @Column(nullable=false)
    private String salt;
    @Column(nullable=false)
    private Instant expiresAt;
    private int attempts;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private OtpStatus status;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public OtpChallenge() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getTransactionId(){ return transactionId; }
    public void setTransactionId(Long v){ this.transactionId=v; }
    public String getOtpHash(){ return otpHash; }
    public void setOtpHash(String v){ this.otpHash=v; }
    public String getSalt(){ return salt; }
    public void setSalt(String v){ this.salt=v; }
    public Instant getExpiresAt(){ return expiresAt; }
    public void setExpiresAt(Instant v){ this.expiresAt=v; }
    public int getAttempts(){ return attempts; }
    public void setAttempts(int v){ this.attempts=v; }
    public OtpStatus getStatus(){ return status; }
    public void setStatus(OtpStatus v){ this.status=v; }
}
