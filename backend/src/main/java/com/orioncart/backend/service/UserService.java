package com.orioncart.backend.service;

import com.orioncart.backend.dto.RegisterRequest;
import com.orioncart.backend.dto.UserDTO;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class UserService {
    @Autowired
    private UserRepository userRepository;

    @Autowired
    private LoyaltyService loyaltyService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired(required = false)
    private EmailService emailService;

    @Transactional
    public User registerCustomer(RegisterRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Registration payload is required");
        }
        User user = new User();
        user.setName(request.getName() != null ? request.getName().trim() : null);
        user.setEmail(request.getEmail());
        user.setPassword(request.getPassword());
        user.setReferredByCode(request.getReferredByCode());
        user.setRole(User.Role.CUSTOMER);
        return registerUser(user);
    }

    @Transactional
    public User registerUser(User user) {
        if (user.getEmail() == null || user.getEmail().trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required");
        }
        String normalizedEmail = user.getEmail().trim().toLowerCase(Locale.ROOT);
        user.setEmail(normalizedEmail);

        if (user.getPassword() == null || user.getPassword().trim().length() < 6) {
            throw new IllegalArgumentException("Password must be at least 6 characters");
        }
        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new IllegalArgumentException("An account with that email already exists");
        }

        // Public registration always creates CUSTOMER accounts; elevated roles are provisioned separately.
        user.setRole(User.Role.CUSTOMER);
        if (user.getPhoneVerified() == null) {
            user.setPhoneVerified(false);
        }
        user.setReferralCode(generateReferralCode(user.getName()));
        user.setPassword(passwordEncoder.encode(user.getPassword()));

        User saved = userRepository.save(user);
        loyaltyService.initializeUserLoyalty(saved);
        loyaltyService.createReferralForNewUser(saved, user.getReferredByCode());

        if (emailService != null) {
            try {
                emailService.sendWelcomeEmail(saved.getEmail(), saved.getName());
            } catch (Exception ignored) {}
        }

        return saved;
    }

    public UserDTO toDto(User user) {
        UserDTO dto = new UserDTO();
        dto.setId(user.getId());
        dto.setEmail(user.getEmail());
        dto.setName(user.getName());
        dto.setRole(user.getRole() != null ? user.getRole().name() : null);
        dto.setShopName(user.getShopName());
        dto.setReferralCode(user.getReferralCode());
        return dto;
    }

    public Optional<User> login(String email, String password) {
        if (email == null || password == null) {
            return Optional.empty();
        }
        Optional<User> user = userRepository.findByEmail(email.trim().toLowerCase(Locale.ROOT));
        if (user.isPresent()) {
            String storedHash = user.get().getPassword();
            if (storedHash != null && passwordEncoder.matches(password, storedHash)) {
                return user;
            }
        }
        return Optional.empty();
    }

    public Optional<User> findById(Long id) {
        return userRepository.findById(id);
    }

    public Optional<User> findByEmail(String email) {
        if (email == null || email.isBlank()) {
            return Optional.empty();
        }
        return userRepository.findByEmail(email.trim().toLowerCase(Locale.ROOT));
    }

    @Transactional
    public Optional<User> becomeSeller(Long userId) {
        Optional<User> maybe = userRepository.findById(userId);
        if (maybe.isPresent()) {
            User user = maybe.get();
            if (user.getRole() == User.Role.ADMIN || user.getRole() == User.Role.DRIVER) {
                throw new IllegalArgumentException("Current role cannot be switched directly to SHOPKEEPER");
            }
            user.setRole(User.Role.SHOPKEEPER);
            userRepository.save(user);
            return Optional.of(user);
        }
        return Optional.empty();
    }

    private String generateReferralCode(String name) {
        String base = (name == null || name.isBlank() ? "LOCAL" : name.replaceAll("[^A-Za-z]", "").toUpperCase());
        if (base.isBlank()) {
            base = "LOCAL";
        }
        base = base.length() > 5 ? base.substring(0, 5) : base;

        String candidate;
        do {
            int suffix = ThreadLocalRandom.current().nextInt(1000, 9999);
            candidate = "LC-" + base + suffix;
        } while (userRepository.findByReferralCodeIgnoreCase(candidate).isPresent());

        return candidate;
    }
}
