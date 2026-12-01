package com.orioncart.backend.dto;

public record RestockSuggestionDTO(
        Long productId,
        String productName,
        String sku,
        int currentStock,
        int lowStockThreshold,
        long unitsSoldLast14Days,
        double dailyVelocity,
        Integer estimatedDaysRemaining,
        int suggestedReorderQty,
        String urgency
) {
}
