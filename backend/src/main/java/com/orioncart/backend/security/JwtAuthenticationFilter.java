package com.orioncart.backend.security;

import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.UserRepository;
import com.orioncart.backend.service.AuthService;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    @Autowired
    private AuthService authService;

    @Autowired
    private UserRepository userRepository;

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        Long authenticatedUserId = null;
        String credentials = null;

        String token = resolveToken(request);
        if (StringUtils.hasText(token)) {
            Optional<Claims> claimsOpt = authService.parseTokenClaims(token);
            if (claimsOpt.isPresent()) {
                Claims claims = claimsOpt.get();
                try {
                    long parsedId = Long.parseLong(claims.getSubject());
                    Optional<User> userOpt = userRepository.findById(parsedId);
                    if (userOpt.isPresent() && isTokenIssuedAfterPasswordChange(claims, userOpt.get())) {
                        authenticatePrincipal(userOpt.get(), token, request);
                    }
                } catch (NumberFormatException ignored) {
                    // Invalid subject claim
                }
            }
        } else if (request.getRequestURI() != null && request.getRequestURI().startsWith("/api/realtime/")) {
            String ticket = request.getParameter("ticket");
            if (StringUtils.hasText(ticket)) {
                Optional<Long> ticketUserOpt = authService.consumeSseTicket(ticket);
                if (ticketUserOpt.isPresent()) {
                    authenticatedUserId = ticketUserOpt.get();
                    credentials = ticket;
                }
            }
            if (authenticatedUserId != null) {
                final String cred = credentials;
                userRepository.findById(authenticatedUserId)
                        .ifPresent(user -> authenticatePrincipal(user, cred, request));
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isTokenIssuedAfterPasswordChange(Claims claims, User user) {
        Instant passwordChangedAt = user.getPasswordChangedAt();
        if (passwordChangedAt == null) {
            return true;
        }
        Date issuedAt = claims.getIssuedAt();
        if (issuedAt == null) {
            return false;
        }
        // Allow 1-second skew for same-second password change/login in tests
        return !issuedAt.toInstant().isBefore(passwordChangedAt.minusSeconds(1));
    }

    private void authenticatePrincipal(User user, String credentials, HttpServletRequest request) {
        UserPrincipal userPrincipal = UserPrincipal.create(user);
        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(userPrincipal, credentials, userPrincipal.getAuthorities());
        authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    private String resolveToken(HttpServletRequest request) {
        String xAuthToken = request.getHeader("X-Auth-Token");
        if (StringUtils.hasText(xAuthToken)) {
            return xAuthToken.trim();
        }

        String bearerToken = request.getHeader("Authorization");
        if (StringUtils.hasText(bearerToken) && bearerToken.startsWith("Bearer ")) {
            return bearerToken.substring(7).trim();
        }

        if (request.getRequestURI() != null && request.getRequestURI().startsWith("/api/realtime/")) {
            String queryToken = request.getParameter("token");
            if (StringUtils.hasText(queryToken)) {
                return queryToken.trim();
            }
        }

        return null;
    }
}
