package com.orioncart.backend.security;

import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class InMemoryRateLimiterStore implements RateLimiterStore {

    private static final class Bucket {
        double tokens;
        long lastRefillMillis;

        Bucket(double tokens, long lastRefillMillis) {
            this.tokens = tokens;
            this.lastRefillMillis = lastRefillMillis;
        }
    }

    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

    @Override
    public boolean tryConsume(String key, int capacity) {
        long now = Instant.now().toEpochMilli();
        double refillPerMillis = capacity / 60_000.0;

        if (buckets.size() > 10_000) {
            buckets.entrySet().removeIf(e -> now - e.getValue().lastRefillMillis > 300_000L);
        }

        Bucket bucket = buckets.computeIfAbsent(key, ignored -> new Bucket(capacity, now));
        synchronized (bucket) {
            long elapsed = Math.max(0L, now - bucket.lastRefillMillis);
            if (elapsed > 0L) {
                bucket.tokens = Math.min(capacity, bucket.tokens + elapsed * refillPerMillis);
                bucket.lastRefillMillis = now;
            }
            if (bucket.tokens >= 1.0) {
                bucket.tokens -= 1.0;
                return true;
            }
            return false;
        }
    }
}
