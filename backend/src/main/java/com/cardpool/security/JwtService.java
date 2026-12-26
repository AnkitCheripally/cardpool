package com.cardpool.security;

import com.cardpool.domain.UserAccount;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

/** HS256 JWT issuing/verification (manual, javax.crypto) + token hashing helpers. */
@Service
public class JwtService {
    private final byte[] secret;
    private final long accessMinutes;
    private final ObjectMapper mapper = new ObjectMapper();
    private static final SecureRandom RANDOM = new SecureRandom();

    public JwtService(@Value("${cardpool.jwt.secret}") String secret,
                      @Value("${cardpool.jwt.access-token-minutes:30}") long accessMinutes) {
        if (secret == null || secret.length() < 32) {
            throw new IllegalStateException("JWT secret must be at least 32 characters (set JWT_SECRET)");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.accessMinutes = accessMinutes;
    }

    public String issueAccessToken(UserAccount user) {
        long now = Instant.now().getEpochSecond();
        String header = b64("{\"alg\":\"HS256\",\"typ\":\"JWT\"}");
        String payload = b64("{\"sub\":\"" + user.getEmail() + "\",\"uid\":" + user.getId()
                + ",\"role\":\"" + user.getRole().name() + "\",\"iat\":" + now
                + ",\"exp\":" + (now + accessMinutes * 60) + "}");
        String data = header + "." + payload;
        return data + "." + b64Bytes(hmac(data));
    }

    public record Claims(String email, Long userId, String role) {}

    public Claims verify(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 3) return null;
            String data = parts[0] + "." + parts[1];
            byte[] expected = hmac(data);
            byte[] actual = Base64.getUrlDecoder().decode(parts[2]);
            if (!MessageDigest.isEqual(expected, actual)) return null;
            JsonNode node = mapper.readTree(Base64.getUrlDecoder().decode(parts[1]));
            if (node.get("exp").asLong() < Instant.now().getEpochSecond()) return null;
            return new Claims(node.get("sub").asText(), node.get("uid").asLong(), node.get("role").asText());
        } catch (Exception e) {
            return null;
        }
    }

    private byte[] hmac(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    private static String b64(String s) { return b64Bytes(s.getBytes(StandardCharsets.UTF_8)); }
    private static String b64Bytes(byte[] b) { return Base64.getUrlEncoder().withoutPadding().encodeToString(b); }

    public static String randomToken() {
        byte[] b = new byte[32]; RANDOM.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    public static String sha256Hex(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    public static String hmacSha256Hex(String secret, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
