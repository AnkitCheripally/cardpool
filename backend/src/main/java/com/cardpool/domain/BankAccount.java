package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="bank_account")
public class BankAccount {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false)
    private String name;
    @Column(nullable=false, unique=true)
    private String code;
    private boolean maintenanceMode;
    private boolean active;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public BankAccount() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public String getName(){ return name; }
    public void setName(String v){ this.name=v; }
    public String getCode(){ return code; }
    public void setCode(String v){ this.code=v; }
    public boolean getMaintenanceMode(){ return maintenanceMode; }
    public boolean isMaintenanceMode(){ return maintenanceMode; }
    public void setMaintenanceMode(boolean v){ this.maintenanceMode=v; }
    public boolean getActive(){ return active; }
    public boolean isActive(){ return active; }
    public void setActive(boolean v){ this.active=v; }
}
