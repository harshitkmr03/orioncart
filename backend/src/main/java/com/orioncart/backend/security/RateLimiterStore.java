package com.orioncart.backend.security;

/**
 * Pluggable token-bucket rate limiter backend.
 * Default single-node implementation is {@link InMemoryRateLimiterStore};
 * provide a Redis-backed {@code @Primary} bean for multi-instance deployments.
 */
public interface RateLimiterStore {
    boolean tryConsume(String key, int capacity);
}
