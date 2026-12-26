package com.cardpool.config;

import com.cardpool.security.SecurityFilters;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.ArrayList;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http,
                                           SecurityFilters.JwtAuthFilter jwtFilter,
                                           SecurityFilters.RateLimitFilter rateLimitFilter,
                                           @Value("${cardpool.sandbox.enabled:false}") boolean sandbox) throws Exception {
        http
            .csrf(csrf -> csrf.disable())
            // Dev/sandbox only: H2 console needs same-origin frames. Production keeps DENY.
            .headers(headers -> headers.frameOptions(frame -> {
                if (sandbox) frame.sameOrigin(); else frame.deny();
            }))
            .cors(cors -> {})
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout").permitAll()
                .requestMatchers("/api/v1/wallet/topup/webhook").permitAll() // HMAC-signed
                .requestMatchers("/actuator/health", "/actuator/info", "/error").permitAll()
                // Dev/sandbox only (springdoc + H2 console disabled in production profile):
                .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**", "/h2-console/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/admin/dashboard/metrics").hasAnyRole("ADMIN", "SUPPORT_AGENT")
                .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                .anyRequest().authenticated())
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint((req, res, e) -> {
                    res.setStatus(401); res.setContentType("application/json");
                    res.getWriter().write("{\"code\":\"UNAUTHORIZED\",\"message\":\"Authentication required\"}");
                })
                .accessDeniedHandler((req, res, e) -> {
                    res.setStatus(403); res.setContentType("application/json");
                    res.getWriter().write("{\"code\":\"FORBIDDEN\",\"message\":\"Insufficient role\"}");
                }))
            .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${cardpool.cors.allowed-origins}") String allowedOrigins,
            @Value("${cardpool.cors.extension-id:}") String extensionId) {
        List<String> origins = new ArrayList<>(List.of(allowedOrigins.split(",")));
        // Strict allow-list: app origins + the single production extension ID.
        if (extensionId != null && !extensionId.isBlank()) {
            origins.add("chrome-extension://" + extensionId.trim());
        }
        CorsConfiguration config = new CorsConfiguration();
        List<String> patterns = new ArrayList<>(origins.stream().map(String::trim).toList());
        patterns.add("chrome-extension://*"); // extension popup/content script (JWT still required)
        config.setAllowedOriginPatterns(patterns);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Idempotency-Key"));
        config.setAllowCredentials(false);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}
