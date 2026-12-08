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
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class AuthService {
    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final long SSE_TICKET_TTL_SECONDS = 60L;

    private final Key signingKey;
    private final long expirationMillis;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, SseTicket> sseTickets = new ConcurrentHashMap<>();

    private record SseTicket(Long userId, Instant expiresAt) {}

    public AuthService(@Value("${jwt.secret:}") String jwtSecret,
                       @Value("${jwt.expiration:86400000}") long jwtExpiration,
                       @Value("${app.security.allow-ephemeral-jwt:true}") boolean allowEphemeralJwt) {
        if (jwtSecret == null || jwtSecret.isBlank() || jwtSecret.getBytes(StandardCharsets.UTF_8).length < 32) {
            if (!allowEphemeralJwt) {
                throw new IllegalStateException("JWT_SECRET must be configured and at least 32 bytes when app.security.allow-ephemeral-jwt=false");
            }
            log.warn("JWT_SECRET is missing or shorter than 32 bytes; generating an ephemeral HMAC-SHA256 key for local/dev runtime.");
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

    public Optional<Claims> parseTokenClaims(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Jws<Claims> parsed = Jwts.parserBuilder()
                    .setSigningKey(signingKey)
                    .build()
                    .parseClaimsJws(token);
            return Optional.of(parsed.getBody());
        } catch (Exception ex) {
            return Optional.empty();
        }
    }

    public Optional<Long> getUserIdForToken(String token) {
        if (token != null && !token.isBlank()) {
            Optional<Claims> claimsOpt = parseTokenClaims(token);
            if (claimsOpt.isPresent()) {
                try {
                    return Optional.of(Long.parseLong(claimsOpt.get().getSubject()));
                } catch (NumberFormatException ignored) {
                    // Fall through to SecurityContextHolder check
                }
            }
        }

        org.springframework.security.core.Authentication auth =
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof com.orioncart.backend.security.UserPrincipal principal) {
            return Optional.of(principal.getId());
        }

        return Optional.empty();
    }

    /**
     * Generates a single-use, short-lived opaque ticket for EventSource SSE streams so long-lived JWTs
     * do not need to be placed in URL query strings.
     */
    public String createSseTicket(Long userId) {
        Instant now = Instant.now();
        sseTickets.entrySet().removeIf(entry -> now.isAfter(entry.getValue().expiresAt()));
        byte[] bytes = new byte[24];
        secureRandom.nextBytes(bytes);
        String ticket = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        sseTickets.put(ticket, new SseTicket(userId, now.plusSeconds(SSE_TICKET_TTL_SECONDS)));
        return ticket;
    }

    public Optional<Long> consumeSseTicket(String ticket) {
        if (ticket == null || ticket.isBlank()) {
            return Optional.empty();
        }
        SseTicket entry = sseTickets.remove(ticket.trim());
        if (entry == null || Instant.now().isAfter(entry.expiresAt())) {
            return Optional.empty();
        }
        return Optional.of(entry.userId());
    }
}
