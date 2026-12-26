package com.cardpool.service;

import com.cardpool.domain.AuditLog;
import com.cardpool.repository.AuditLogRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;

public final class SupportServices {
    private SupportServices() {}

    @Service
    public static class AuditService {
        private final AuditLogRepository repo;
        public AuditService(AuditLogRepository repo) { this.repo = repo; }
        @Transactional
        public void log(String actor, String action, String entity, String details) {
            AuditLog a = new AuditLog();
            a.setActor(actor); a.setAction(action); a.setEntity(entity);
            a.setDetails(details == null ? null : details.substring(0, Math.min(details.length(), 2000)));
            repo.save(a);
        }
    }

    /**
     * AES-256-GCM field-level encryption for sensitive metadata at rest.
     * Key from FIELD_ENCRYPTION_KEY (base64, 32 bytes) via Secrets Manager in
     * production. Card data needs no field encryption: only tokens/masks exist.
     */
    @Service
    public static class FieldEncryptionService {
        private final SecretKeySpec key;
        private static final SecureRandom RANDOM = new SecureRandom();
        public FieldEncryptionService(@Value("${cardpool.encryption.key:}") String base64Key) {
            if (base64Key == null || base64Key.isBlank()) {
                byte[] dev = new byte[32]; // dev/sandbox fallback; set env key in production
                System.arraycopy("cardpool-dev-key-do-not-use-prod".getBytes(StandardCharsets.UTF_8), 0, dev, 0, 32);
                this.key = new SecretKeySpec(dev, "AES");
            } else {
                byte[] raw = Base64.getDecoder().decode(base64Key);
                if (raw.length != 32) throw new IllegalStateException("FIELD_ENCRYPTION_KEY must decode to 32 bytes");
                this.key = new SecretKeySpec(raw, "AES");
            }
        }
        public String encrypt(String plaintext) {
            try {
                byte[] iv = new byte[12]; RANDOM.nextBytes(iv);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
                byte[] ct = c.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
                byte[] out = new byte[iv.length + ct.length];
                System.arraycopy(iv, 0, out, 0, iv.length);
                System.arraycopy(ct, 0, out, iv.length, ct.length);
                return Base64.getEncoder().encodeToString(out);
            } catch (Exception e) { throw new IllegalStateException(e); }
        }
        public String decrypt(String encoded) {
            try {
                byte[] all = Base64.getDecoder().decode(encoded);
                byte[] iv = new byte[12]; System.arraycopy(all, 0, iv, 0, 12);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
                return new String(c.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
            } catch (Exception e) { throw new IllegalStateException(e); }
        }
    }

    /**
     * Lock abstraction. Default in-memory (single instance / sandbox).
     * Production: Redis distributed locks (REDIS_URL) behind this interface,
     * in addition to DB pessimistic locks + idempotency unique constraints.
     */
    public interface LockService {
        <T> T withLock(String key, java.util.function.Supplier<T> action);
    }

    @Service
    public static class InMemoryLockService implements LockService {
        private final ConcurrentHashMap<String, ReentrantLock> locks = new ConcurrentHashMap<>();
        @Override public <T> T withLock(String key, java.util.function.Supplier<T> action) {
            ReentrantLock lock = locks.computeIfAbsent(key, k -> new ReentrantLock());
            lock.lock();
            try { return action.get(); } finally { lock.unlock(); }
        }
    }
}
