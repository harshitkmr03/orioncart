package com.orioncart.backend.event;

public record RealtimePushEvent(Long userId, String eventName, Object payload) {
}
