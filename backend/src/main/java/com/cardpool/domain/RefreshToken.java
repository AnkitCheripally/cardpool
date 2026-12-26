package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="refresh_token")
public class RefreshToken {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private Long userId;
    @Column(nullable=false, unique=true)
    private String tokenHash;
    @Column(nullable=false)
    private Instant expiresAt;
    private boolean revoked;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public RefreshToken() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public Long getUserId(){ return userId; }
    public void setUserId(Long v){ this.userId=v; }
    public String getTokenHash(){ return tokenHash; }
    public void setTokenHash(String v){ this.tokenHash=v; }
    public Instant getExpiresAt(){ return expiresAt; }
    public void setExpiresAt(Instant v){ this.expiresAt=v; }
    public boolean getRevoked(){ return revoked; }
    public boolean isRevoked(){ return revoked; }
    public void setRevoked(boolean v){ this.revoked=v; }
}
