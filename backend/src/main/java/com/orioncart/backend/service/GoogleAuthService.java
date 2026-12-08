package com.orioncart.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.orioncart.backend.dto.LoginResponse;
import com.orioncart.backend.dto.UserDTO;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.Set;
import java.util.UUID;

@Service
public class GoogleAuthService {
    private static final Logger log = LoggerFactory.getLogger(GoogleAuthService.class);
    private static final Set<String> VALID_ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AuthService authService;

    @Autowired
    private LoyaltyService loyaltyService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired(required = false)
    private EmailService emailService;

    private final RestTemplate restTemplate;

    @Value("${google.client.id:${GOOGLE_CLIENT_ID:}}")
    private String expectedClientId;

    public GoogleAuthService() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(5000);
        this.restTemplate = new RestTemplate(factory);
    }

    public LoginResponse authenticateWithGoogle(String credential) {
        if (credential == null || credential.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Google credential token is required");
        }

        try {
            URI verifyUri = UriComponentsBuilder
                    .fromUriString("https://oauth2.googleapis.com/tokeninfo")
                    .queryParam("id_token", credential.trim())
                    .build()
                    .toUri();
            ResponseEntity<String> response = restTemplate.getForEntity(verifyUri, String.class);

            if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google token");
            }

            JsonNode payload = objectMapper.readTree(response.getBody());

            String iss = payload.hasNonNull("iss") ? payload.get("iss").asText() : "";
            if (!VALID_ISSUERS.contains(iss)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google token issuer");
            }

            boolean emailVerified = payload.hasNonNull("email_verified")
                    && ("true".equalsIgnoreCase(payload.get("email_verified").asText()) || payload.get("email_verified").asBoolean(false));
            if (!emailVerified) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google account email is not verified");
            }

            if (expectedClientId != null && !expectedClientId.isBlank()) {
                String aud = payload.hasNonNull("aud") ? payload.get("aud").asText() : "";
                if (!expectedClientId.equals(aud)) {
                    log.warn("Rejected Google token with mismatched aud: {}", aud);
                    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google token audience mismatch");
                }
            }

            String email = payload.hasNonNull("email") ? payload.get("email").asText().toLowerCase().trim() : null;
            if (email == null || email.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Google token does not contain a valid email address");
            }

            String name = payload.hasNonNull("name") ? payload.get("name").asText() : email.split("@")[0];

            User user = userRepository.findByEmail(email).orElseGet(() -> {
                log.info("Auto-registering new Google OAuth user: {}", email);
                User newUser = new User();
                newUser.setEmail(email);
                newUser.setUsername(email);
                newUser.setName(name);
                newUser.setRole(User.Role.CUSTOMER);
                newUser.setPassword(passwordEncoder.encode(UUID.randomUUID().toString()));
                newUser.setPhoneVerified(true);
                User saved = userRepository.save(newUser);
                loyaltyService.initializeUserLoyalty(saved);
                loyaltyService.createReferralForNewUser(saved, null);

                if (emailService != null) {
                    try {
                        emailService.sendWelcomeEmail(saved.getEmail(), saved.getName());
                    } catch (Exception ignored) {}
                }

                return saved;
            });

            String token = authService.createTokenForUser(user.getId());
            UserDTO dto = new UserDTO();
            dto.setId(user.getId());
            dto.setEmail(user.getEmail());
            dto.setName(user.getName());
            dto.setRole(user.getRole() != null ? user.getRole().name() : "CUSTOMER");
            dto.setShopName(user.getShopName());
            dto.setReferralCode(user.getReferralCode());

            return new LoginResponse(token, dto);

        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception ex) {
            log.error("Failed to authenticate Google token: {}", ex.getMessage());
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Failed to verify Google token");
        }
    }
}
