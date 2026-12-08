package com.orioncart.backend.controller;

import com.orioncart.backend.dto.ForgotPasswordRequest;
import com.orioncart.backend.dto.GoogleAuthRequest;
import com.orioncart.backend.dto.LoginRequest;
import com.orioncart.backend.dto.LoginResponse;
import com.orioncart.backend.dto.RegisterRequest;
import com.orioncart.backend.dto.ResetPasswordRequest;
import com.orioncart.backend.dto.UserDTO;
import com.orioncart.backend.dto.VerifyOtpRequest;
import com.orioncart.backend.model.User;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.GoogleAuthService;
import com.orioncart.backend.service.PasswordResetService;
import com.orioncart.backend.service.UserService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private UserService userService;

    @Autowired
    private AuthService authService;

    @Autowired
    private PasswordResetService passwordResetService;

    @Autowired
    private GoogleAuthService googleAuthService;

    @Value("${app.demo-seed.enabled:false}")
    private boolean demoSeedEnabled;

    private static final Map<String, String> DEMO_ROLE_USERNAMES = Map.of(
            "buyer", "buyer",
            "customer", "buyer",
            "seller", "seller",
            "shopkeeper", "seller",
            "driver", "driver",
            "admin", "admin"
    );

    @PostMapping("/register")
    public ResponseEntity<UserDTO> register(@Valid @RequestBody RegisterRequest request) {
        User saved = userService.registerCustomer(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(userService.toDto(saved));
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest loginRequest) {
        Optional<User> user = userService.login(loginRequest.getEmail(), loginRequest.getPassword());
        if (user.isPresent()) {
            User u = user.get();
            String token = authService.createTokenForUser(u.getId());
            return ResponseEntity.ok(new LoginResponse(token, userService.toDto(u)));
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
    }

    /**
     * Issues a real JWT for a seeded showcase persona when app.demo-seed.enabled=true,
     * keeping Recruiter Quick Demo functional even when deploy environments randomize APP_DEMO_SEED_PASSWORD.
     */
    @PostMapping("/demo-login")
    public ResponseEntity<LoginResponse> demoLogin(@RequestBody(required = false) Map<String, String> body) {
        if (!demoSeedEnabled) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Demo login is disabled in this environment");
        }
        String rawKey = body != null ? body.getOrDefault("role", body.getOrDefault("username", "")) : "";
        String targetUsername = DEMO_ROLE_USERNAMES.get(rawKey.trim().toLowerCase(Locale.ROOT));
        if (targetUsername == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid demo role requested");
        }
        User u = userService.findByEmail(targetUsername)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Seeded demo account not found"));
        String token = authService.createTokenForUser(u.getId());
        return ResponseEntity.ok(new LoginResponse(token, userService.toDto(u)));
    }

    @PostMapping("/google")
    public ResponseEntity<LoginResponse> googleLogin(@Valid @RequestBody GoogleAuthRequest request) {
        LoginResponse resp = googleAuthService.authenticateWithGoogle(request.getCredential());
        return ResponseEntity.ok(resp);
    }

    @PutMapping("/become-seller/{id}")
    public ResponseEntity<?> becomeSeller(@PathVariable("id") Long id,
                                          @RequestHeader(value = "X-Auth-Token", required = false) String token) {
        Optional<Long> callerIdOpt = authService.getUserIdForToken(token);
        if (callerIdOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Collections.singletonMap("message", "Missing or invalid authentication token"));
        }
        if (!callerIdOpt.get().equals(id)) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Collections.singletonMap("message", "Forbidden: token does not match target user"));
        }

        Optional<UserDTO> updated = userService.becomeSeller(id).map(userService::toDto);
        return updated.map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(passwordResetService.sendResetOtp(request.getEmail()));
    }

    @PostMapping("/verify-otp")
    public ResponseEntity<?> verifyOtp(@Valid @RequestBody VerifyOtpRequest request) {
        return ResponseEntity.ok(passwordResetService.verifyOtp(request.getEmail(), request.getOtp()));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        return ResponseEntity.ok(passwordResetService.resetPassword(request.getEmail(), request.getOtp(), request.getNewPassword()));
    }
}
