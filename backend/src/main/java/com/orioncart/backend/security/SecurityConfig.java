package com.orioncart.backend.security;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
public class SecurityConfig {

    @Autowired
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @Autowired
    private CustomAuthenticationEntryPoint authenticationEntryPoint;

    @Autowired
    private CustomAccessDeniedHandler accessDeniedHandler;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authenticationConfiguration) throws Exception {
        return authenticationConfiguration.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(List.of("*"));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(false);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler)
                )
                .authorizeHttpRequests(auth -> auth
                        // Public endpoints: auth, health, error, payment webhooks
                        .requestMatchers("/api/auth/**", "/api/health", "/error", "/api/payments/webhook").permitAll()
                        // Analytics requires authenticated shop owner
                        .requestMatchers(HttpMethod.GET, "/api/shops/*/analytics/**").hasRole("SHOPKEEPER")
                        // Public catalog, discovery & recommendations endpoints
                        .requestMatchers(HttpMethod.GET, "/api/shops/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/products/*/notify-me").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/products/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/master-products/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/discovery/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/reviews/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/coupons/validate").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/delivery/**").permitAll()
                        .requestMatchers("/api/supabase/**").permitAll()

                        // Admin endpoints
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/disputes/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/coupons/admin/**").hasRole("ADMIN")

                        // Driver / Fleet portal endpoints
                        .requestMatchers("/api/driver/**").hasAnyRole("DRIVER", "SHOPKEEPER", "ADMIN")

                        // Product notify-me alerts (any authenticated buyer)
                        .requestMatchers(HttpMethod.POST, "/api/products/*/notify-me").authenticated()

                        // Shopkeeper role-protected endpoints
                        .requestMatchers(HttpMethod.POST, "/api/shops/**").hasRole("SHOPKEEPER")
                        .requestMatchers(HttpMethod.PUT, "/api/shops/**").hasRole("SHOPKEEPER")
                        .requestMatchers(HttpMethod.DELETE, "/api/shops/**").hasRole("SHOPKEEPER")
                        .requestMatchers(HttpMethod.POST, "/api/products/**").hasRole("SHOPKEEPER")
                        .requestMatchers(HttpMethod.PUT, "/api/products/**").hasRole("SHOPKEEPER")
                        .requestMatchers(HttpMethod.DELETE, "/api/products/**").hasRole("SHOPKEEPER")
                        .requestMatchers("/api/coupons/shop/**").hasRole("SHOPKEEPER")
                        .requestMatchers(HttpMethod.PUT, "/api/coupons/*/toggle").hasAnyRole("SHOPKEEPER", "ADMIN")

                        // Authenticated user endpoints
                        .requestMatchers("/api/cart/**").authenticated()
                        .requestMatchers("/api/orders/**").authenticated()
                        .requestMatchers("/api/loyalty/**").authenticated()
                        .requestMatchers("/api/wishlist/**").authenticated()
                        .requestMatchers("/api/notifications/**").authenticated()
                        .requestMatchers("/api/disputes/**").authenticated()
                        .requestMatchers("/api/payments/**").authenticated()
                        .requestMatchers("/api/addresses/**").authenticated()
                        .requestMatchers("/api/realtime/**").authenticated()

                        // Everything else requires authentication
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
