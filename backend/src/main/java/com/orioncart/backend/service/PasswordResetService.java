package com.orioncart.backend.service;

import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class PasswordResetService {

    private static final int OTP_EXPIRY_MINUTES = 10;
    private static final int MAX_VERIFY_ATTEMPTS = 5;
    private static final Set<String> PROTECTED_DEMO_ACCOUNTS = Set.of("buyer", "seller", "driver", "admin");
    private final SecureRandom secureRandom = new SecureRandom();
    private final ConcurrentHashMap<String, OtpEntry> otpStore = new ConcurrentHashMap<>();

    @Value("${app.demo-seed.enabled:false}")
    private boolean demoSeedEnabled;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EmailService emailService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    public static class OtpEntry {
        private final String otp;
        private final Instant expiresAt;
        private final AtomicInteger failedAttempts = new AtomicInteger(0);

        public OtpEntry(String otp, Instant expiresAt) {
            this.otp = otp;
            this.expiresAt = expiresAt;
        }

        public String getOtp() {
            return otp;
        }

        public boolean isExpired() {
            return Instant.now().isAfter(expiresAt);
        }

        public int incrementFailedAttempts() {
            return failedAttempts.incrementAndGet();
        }
    }

    public Map<String, Object> sendResetOtp(String email) {
        purgeExpiredEntries();
        String normalized = normalizeEmail(email);
        guardDemoAccountModification(normalized);
        User user = userRepository.findByEmail(normalized)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No account found with this email"));
        String recipientName = user.getName() != null && !user.getName().isBlank() ? user.getName() : "OrionCart User";

        String otp = generateNumericOtp();
        Instant expiresAt = Instant.now().plus(OTP_EXPIRY_MINUTES, ChronoUnit.MINUTES);
        otpStore.put(normalized, new OtpEntry(otp, expiresAt));

        boolean emailDispatched = emailService.sendPasswordResetOtp(normalized, otp, recipientName);

        return Map.of(
                "message", "Verification OTP sent to " + email,
                "email", normalized,
                "expiresInMinutes", OTP_EXPIRY_MINUTES,
                "emailDispatched", emailDispatched
        );
    }

    public Map<String, Object> verifyOtp(String email, String otp) {
        validateOtpEntry(email, otp);
        return Map.of(
                "valid", true,
                "message", "OTP verified successfully"
        );
    }

    public Map<String, Object> resetPassword(String email, String otp, String newPassword) {
        if (newPassword == null || newPassword.trim().length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at least 6 characters");
        }

        String normalized = normalizeEmail(email);
        guardDemoAccountModification(normalized);
        validateOtpEntry(normalized, otp);

        User user = userRepository.findByEmail(normalized)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No account found with this email"));

        user.setPassword(passwordEncoder.encode(newPassword));
        user.setPasswordChangedAt(Instant.now());
        userRepository.save(user);

        // Invalidate OTP immediately to prevent replay
        otpStore.remove(normalized);

        return Map.of(
                "message", "Password reset successfully. You can now login with your new password.",
                "email", normalized
        );
    }

    private void validateOtpEntry(String email, String otp) {
        String normalized = normalizeEmail(email);
        OtpEntry entry = otpStore.get(normalized);

        if (entry == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No OTP request found for this email. Please request a new code.");
        }

        if (entry.isExpired()) {
            otpStore.remove(normalized);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "OTP has expired. Please request a new code.");
        }

        if (otp == null || !entry.getOtp().equals(otp.trim())) {
            int attempts = entry.incrementFailedAttempts();
            if (attempts >= MAX_VERIFY_ATTEMPTS) {
                otpStore.remove(normalized);
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many invalid OTP attempts. Please request a new code.");
            }
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid OTP code.");
        }
    }

    private void purgeExpiredEntries() {
        otpStore.entrySet().removeIf(entry -> entry.getValue().isExpired());
    }

    private String generateNumericOtp() {
        int code = secureRandom.nextInt(900000) + 100000;
        return String.valueOf(code);
    }

    private void guardDemoAccountModification(String normalized) {
        if (demoSeedEnabled && PROTECTED_DEMO_ACCOUNTS.contains(normalized)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Demo showcase accounts are password-protected. Register a new account to test password recovery."
            );
        }
    }

    private String normalizeEmail(String email) {
        if (email == null || email.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email is required");
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
