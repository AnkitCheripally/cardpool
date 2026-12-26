package com.cardpool.service;

import com.cardpool.common.ApiException;
import com.cardpool.domain.*;
import com.cardpool.dto.Dtos;
import com.cardpool.repository.*;
import com.cardpool.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Service
public class AuthService {
    private final UserAccountRepository users;
    private final WalletAccountRepository wallets;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final SupportServices.AuditService audit;
    private final long refreshDays;

    public AuthService(UserAccountRepository users, WalletAccountRepository wallets,
                       RefreshTokenRepository refreshTokens, PasswordEncoder encoder,
                       JwtService jwt, SupportServices.AuditService audit,
                       @Value("${cardpool.jwt.refresh-token-days:14}") long refreshDays) {
        this.users = users; this.wallets = wallets; this.refreshTokens = refreshTokens;
        this.encoder = encoder; this.jwt = jwt; this.audit = audit; this.refreshDays = refreshDays;
    }

    @Transactional
    public Dtos.RegisterResponse register(Dtos.RegisterRequest req) {
        String email = req.email().trim().toLowerCase();
        if (users.findByEmail(email).isPresent()) {
            throw ApiException.conflict("EMAIL_TAKEN", "An account with this email already exists");
        }
        UserAccount u = createUser(email, req.password(), req.fullName(), Role.USER);
        audit.log(email, "AUTH_REGISTER", "UserAccount:" + u.getId(), "User registered");
        return new Dtos.RegisterResponse(u.getId(), u.getEmail(), u.getRole().name());
    }

    @Transactional
    public UserAccount createUser(String email, String rawPassword, String fullName, Role role) {
        UserAccount u = new UserAccount();
        u.setEmail(email.trim().toLowerCase());
        u.setPasswordHash(encoder.encode(rawPassword)); // BCrypt, never plaintext
        u.setFullName(fullName); u.setRole(role); u.setActive(true);
        users.save(u);
        WalletAccount w = new WalletAccount();
        w.setOwnerId(u.getId()); w.setType(WalletType.USER);
        w.setAvailablePaise(0); w.setHeldPaise(0);
        wallets.save(w);
        return u;
    }

    @Transactional
    public Dtos.AuthResponse login(Dtos.LoginRequest req) {
        UserAccount u = users.findByEmail(req.email().trim().toLowerCase())
                .filter(x -> x.isActive() && encoder.matches(req.password(), x.getPasswordHash()))
                .orElseThrow(() -> ApiException.unauthorized("Invalid email or password"));
        audit.log(u.getEmail(), "AUTH_LOGIN", "UserAccount:" + u.getId(), "Login");
        return tokens(u);
    }

    @Transactional
    public Dtos.AuthResponse refresh(Dtos.RefreshRequest req) {
        RefreshToken rt = refreshTokens.findByTokenHash(JwtService.sha256Hex(req.refreshToken()))
                .filter(t -> !t.isRevoked() && t.getExpiresAt().isAfter(Instant.now()))
                .orElseThrow(() -> ApiException.unauthorized("Invalid or expired refresh token"));
        rt.setRevoked(true); refreshTokens.save(rt); // rotation
        UserAccount u = users.findById(rt.getUserId()).orElseThrow(() -> ApiException.unauthorized("User not found"));
        return tokens(u);
    }

    @Transactional
    public void logout(Dtos.RefreshRequest req) {
        refreshTokens.findByTokenHash(JwtService.sha256Hex(req.refreshToken()))
                .ifPresent(rt -> { rt.setRevoked(true); refreshTokens.save(rt); });
    }

    private Dtos.AuthResponse tokens(UserAccount u) {
        String refresh = JwtService.randomToken();
        RefreshToken rt = new RefreshToken();
        rt.setUserId(u.getId());
        rt.setTokenHash(JwtService.sha256Hex(refresh)); // hashed at rest
        rt.setExpiresAt(Instant.now().plus(refreshDays, ChronoUnit.DAYS));
        rt.setRevoked(false);
        refreshTokens.save(rt);
        return new Dtos.AuthResponse(jwt.issueAccessToken(u), refresh, u.getRole().name(), u.getEmail(), u.getId());
    }
}
