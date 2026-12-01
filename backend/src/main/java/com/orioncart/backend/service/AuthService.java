package com.orioncart.backend.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.util.Date;
import java.util.Optional;

@Service
public class AuthService {
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private final Key signingKey;
    private final long expirationMillis;

    public AuthService(@Value("${jwt.secret:}") String jwtSecret,
                       @Value("${jwt.expiration:86400000}") long jwtExpiration) {
        if (jwtSecret == null || jwtSecret.isBlank() || jwtSecret.getBytes(StandardCharsets.UTF_8).length < 32) {
            log.warn("JWT_SECRET is missing or shorter than 32 bytes; generating an ephemeral HMAC-SHA256 key for this runtime. Set JWT_SECRET in production.");
            this.signingKey = Keys.secretKeyFor(SignatureAlgorithm.HS256);
        } else {
            this.signingKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        }
        this.expirationMillis = jwtExpiration;
    }

    public String createTokenForUser(Long userId) {
        long now = System.currentTimeMillis();
        Date issuedAt = new Date(now);
        Date exp = new Date(now + expirationMillis);

        return Jwts.builder()
                .setSubject(userId.toString())
                .setIssuedAt(issuedAt)
                .setExpiration(exp)
                .signWith(signingKey, SignatureAlgorithm.HS256)
                .compact();
    }

    public Optional<Long> getUserIdForToken(String token) {
        if (token != null && !token.isBlank()) {
            try {
                Jws<Claims> parsed = Jwts.parserBuilder()
                        .setSigningKey(signingKey)
                        .build()
                        .parseClaimsJws(token);
                String sub = parsed.getBody().getSubject();
                return Optional.of(Long.parseLong(sub));
            } catch (Exception ex) {
                // Continue to check SecurityContextHolder
            }
        }

        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof com.orioncart.backend.security.UserPrincipal principal) {
            return Optional.of(principal.getId());
        }

        return Optional.empty();
    }

    public void invalidateToken(String token) {
        // Stateless JWTs cannot be invalidated server-side without additional storage.
        // For now, no-op. To support invalidation, persist tokens or use a revocation list.
    }
}

