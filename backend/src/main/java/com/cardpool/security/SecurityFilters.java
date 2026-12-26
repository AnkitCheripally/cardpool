package com.cardpool.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

public final class SecurityFilters {
    private SecurityFilters() {}

    public record AuthenticatedUser(Long userId, String email, String role) {}

    public static AuthenticatedUser currentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthenticatedUser u)) {
            throw new IllegalStateException("No authenticated user");
        }
        return u;
    }

    @Component
    public static class JwtAuthFilter extends OncePerRequestFilter {
        private final JwtService jwt;
        public JwtAuthFilter(JwtService jwt) { this.jwt = jwt; }
        @Override
        protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            String header = req.getHeader("Authorization");
            if (header != null && header.startsWith("Bearer ")) {
                JwtService.Claims claims = jwt.verify(header.substring(7));
                if (claims != null) {
                    var principal = new AuthenticatedUser(claims.userId(), claims.email(), claims.role());
                    var auth = new UsernamePasswordAuthenticationToken(principal, null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + claims.role())));
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            }
            chain.doFilter(req, res);
        }
    }

    /**
     * Simple in-memory fixed-window rate limiter. Production: replace with a
     * Redis-backed limiter (docker-compose includes Redis) behind this filter.
     */
    @Component
    public static class RateLimitFilter extends OncePerRequestFilter {
        private record Window(long minute, AtomicInteger count) {}
        private final Map<String, Window> windows = new ConcurrentHashMap<>();
        @Override
        protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            String path = req.getRequestURI();
            int limit = path.startsWith("/api/v1/auth/") ? 120 : 600;
            long minute = System.currentTimeMillis() / 60_000;
            String key = req.getRemoteAddr() + ":" + (path.startsWith("/api/v1/auth/") ? "auth" : "api");
            Window w = windows.compute(key, (k, old) ->
                    (old == null || old.minute() != minute) ? new Window(minute, new AtomicInteger(0)) : old);
            if (w.count().incrementAndGet() > limit) {
                res.setStatus(429);
                res.setContentType("application/json");
                res.getWriter().write("{\"code\":\"RATE_LIMITED\",\"message\":\"Too many requests\"}");
                return;
            }
            chain.doFilter(req, res);
        }
    }
}
