package com.orioncart.backend.dto;

import java.util.List;
import java.util.Map;

public record SellerAnalyticsTrendsDTO(
        int days,
        double totalRevenue,
        long totalOrders,
        List<DailyMetric> dailySeries,
        Map<String, Long> fulfillmentBreakdown,
        List<TopProductMetric> topProducts
) {
    public record DailyMetric(String date, double revenue, long orders) {
    }

    public record TopProductMetric(Long productId, String productName, long unitsSold, double revenue) {
    }
}
