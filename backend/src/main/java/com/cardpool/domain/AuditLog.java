package com.cardpool.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="audit_log")
public class AuditLog {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;
    private String actor;
    @Column(nullable=false)
    private String action;
    private String entity;
    @Column(length=2000)
    private String details;
    @Column(nullable=false) private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    @PreUpdate void touch(){ this.updatedAt = Instant.now(); }
    public AuditLog() {}
    public Long getId(){ return id; }
    public Instant getCreatedAt(){ return createdAt; }
    public Instant getUpdatedAt(){ return updatedAt; }
    public String getActor(){ return actor; }
    public void setActor(String v){ this.actor=v; }
    public String getAction(){ return action; }
    public void setAction(String v){ this.action=v; }
    public String getEntity(){ return entity; }
    public void setEntity(String v){ this.entity=v; }
    public String getDetails(){ return details; }
    public void setDetails(String v){ this.details=v; }
}
