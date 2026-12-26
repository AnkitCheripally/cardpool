package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="user_account")
public class UserAccount {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false, unique=true)
    private String email;
    @Column(nullable=false)
    private String passwordHash;
    private String fullName;
    @Enumerated(EnumType.STRING) @Column(nullable=false)
    private Role role;
    private boolean active;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public UserAccount() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public String getEmail(){ return email; }
    public void setEmail(String v){ this.email=v; }
    public String getPasswordHash(){ return passwordHash; }
    public void setPasswordHash(String v){ this.passwordHash=v; }
    public String getFullName(){ return fullName; }
    public void setFullName(String v){ this.fullName=v; }
    public Role getRole(){ return role; }
    public void setRole(Role v){ this.role=v; }
    public boolean getActive(){ return active; }
    public boolean isActive(){ return active; }
    public void setActive(boolean v){ this.active=v; }
}
