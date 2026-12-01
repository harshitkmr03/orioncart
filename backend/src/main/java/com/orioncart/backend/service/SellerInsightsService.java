package com.orioncart.backend.service;

import com.orioncart.backend.dto.OrderSlipDTO;
import com.orioncart.backend.dto.OrderSlipItemDTO;
import com.orioncart.backend.dto.RestockSuggestionDTO;
import com.orioncart.backend.dto.SellerAnalyticsTrendsDTO;
import com.orioncart.backend.dto.SellerOverviewDTO;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class SellerInsightsService {

    @Autowired
    private ShopRepository shopRepository;

    @Autowired
    private OrderService orderService;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private ReviewService reviewService;

    public SellerOverviewDTO getOverview(Long shopId, LocalDate date) {
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));

        LocalDate targetDate = date == null ? LocalDate.now() : date;
        List<Order> orders = orderService.getOrdersByShop(shop.getId());

        double todaysSales = orders.stream()
                .filter(order -> order.getCreatedAt() != null && order.getCreatedAt().toLocalDate().equals(targetDate))
                .filter(order -> order.getStatus() == Order.OrderStatus.CONFIRMED
                        || order.getStatus() == Order.OrderStatus.READY
                        || order.getStatus() == Order.OrderStatus.COMPLETED)
                .mapToDouble(Order::getTotalAmount)
                .sum();

        int pendingOrders = (int) orders.stream()
                .filter(order -> order.getStatus() == Order.OrderStatus.PENDING || order.getStatus() == Order.OrderStatus.CONFIRMED)
                .count();

        int lowStockProducts = (int) productRepository.findByShopIdOrderByNameAsc(shop.getId()).stream()
                .filter(product -> product.getStockQuantity() <= (product.getLowStockThreshold() == null ? 5 : product.getLowStockThreshold()))
                .count();

        ReviewService.ShopReviewSnapshot snapshot = reviewService.getShopReviewSnapshot(shop.getId());

        return new SellerOverviewDTO(
                roundCurrency(todaysSales),
                pendingOrders,
                lowStockProducts,
                snapshot.averageRating(),
                snapshot.reviewCount()
        );
    }

    public OrderSlipDTO getOrderSlip(Long orderId) {
        Order order = orderService.getOrderById(orderId);
        return new OrderSlipDTO(
                order.getId(),
                order.getContactName(),
                order.getContactPhone(),
                order.getFulfillmentType() != null ? order.getFulfillmentType().name() : null,
                order.getScheduledSlot(),
                order.getScheduleTime(),
                order.getDeliveryAddress(),
                order.getStatus() != null ? order.getStatus().name() : null,
                order.getSubtotalAmount(),
                order.getTaxAmount(),
                order.getDeliveryCharge(),
                order.getTotalAmount(),
                order.getNote(),
                order.getCreatedAt(),
                order.getItems() == null ? List.of() : order.getItems().stream()
                        .map(item -> new OrderSlipItemDTO(
                                item.getProduct() != null ? item.getProduct().getId() : null,
                                item.getProduct() != null ? item.getProduct().getName() : null,
                                item.getQuantity(),
                                item.getPrice()
                        ))
                        .toList()
        );
    }

    public SellerAnalyticsTrendsDTO getTrends(Long shopId, int days) {
        int windowDays = Math.max(1, Math.min(days, 90));
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));

        LocalDate today = LocalDate.now();
        LocalDate startDate = today.minusDays(windowDays - 1L);
        List<Order> orders = orderService.getOrdersByShop(shop.getId()).stream()
                .filter(o -> o.getStatus() != Order.OrderStatus.CANCELLED)
                .filter(o -> o.getCreatedAt() != null && !o.getCreatedAt().toLocalDate().isBefore(startDate))
                .toList();

        Map<LocalDate, Double> revenueByDay = new LinkedHashMap<>();
        Map<LocalDate, Long> ordersByDay = new LinkedHashMap<>();
        for (int i = 0; i < windowDays; i++) {
            LocalDate day = startDate.plusDays(i);
            revenueByDay.put(day, 0.0);
            ordersByDay.put(day, 0L);
        }

        Map<String, Long> fulfillmentBreakdown = new LinkedHashMap<>();
        fulfillmentBreakdown.put("PICKUP", 0L);
        fulfillmentBreakdown.put("SCHEDULED", 0L);
        fulfillmentBreakdown.put("AGENT", 0L);

        Map<Long, long[]> productUnits = new LinkedHashMap<>();
        Map<Long, double[]> productRevenue = new LinkedHashMap<>();
        Map<Long, String> productNames = new LinkedHashMap<>();

        double totalRevenue = 0.0;
        for (Order order : orders) {
            LocalDate day = order.getCreatedAt().toLocalDate();
            double orderRevenue = order.getTotalAmount();
            totalRevenue += orderRevenue;
            revenueByDay.computeIfPresent(day, (k, v) -> v + orderRevenue);
            ordersByDay.computeIfPresent(day, (k, v) -> v + 1);

            String method = order.getFulfillmentType() != null ? order.getFulfillmentType().name() : "SCHEDULED";
            fulfillmentBreakdown.merge(method, 1L, Long::sum);

            if (order.getItems() != null) {
                for (OrderItem item : order.getItems()) {
                    if (!shop.getId().equals(item.getShopId()) || item.getProduct() == null) {
                        continue;
                    }
                    Long pid = item.getProduct().getId();
                    productNames.putIfAbsent(pid, item.getProduct().getName());
                    productUnits.computeIfAbsent(pid, k -> new long[1])[0] += item.getQuantity();
                    productRevenue.computeIfAbsent(pid, k -> new double[1])[0] += item.getPrice() * item.getQuantity();
                }
            }
        }

        List<SellerAnalyticsTrendsDTO.DailyMetric> dailySeries = new ArrayList<>();
        for (LocalDate day : revenueByDay.keySet()) {
            dailySeries.add(new SellerAnalyticsTrendsDTO.DailyMetric(
                    day.toString(),
                    roundCurrency(revenueByDay.get(day)),
                    ordersByDay.get(day)
            ));
        }

        List<SellerAnalyticsTrendsDTO.TopProductMetric> topProducts = productNames.entrySet().stream()
                .map(entry -> new SellerAnalyticsTrendsDTO.TopProductMetric(
                        entry.getKey(),
                        entry.getValue(),
                        productUnits.get(entry.getKey())[0],
                        roundCurrency(productRevenue.get(entry.getKey())[0])
                ))
                .sorted(Comparator.comparingLong(SellerAnalyticsTrendsDTO.TopProductMetric::unitsSold).reversed())
                .limit(5)
                .toList();

        return new SellerAnalyticsTrendsDTO(
                windowDays,
                roundCurrency(totalRevenue),
                orders.size(),
                dailySeries,
                fulfillmentBreakdown,
                topProducts
        );
    }

    public List<RestockSuggestionDTO> getRestockSuggestions(Long shopId) {
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));

        LocalDateTime cutoff = LocalDateTime.now().minusDays(14);
        Map<Long, Long> unitsSold14d = new LinkedHashMap<>();
        for (Order order : orderService.getOrdersByShop(shop.getId())) {
            if (order.getStatus() == Order.OrderStatus.CANCELLED || order.getCreatedAt() == null || order.getCreatedAt().isBefore(cutoff)) {
                continue;
            }
            if (order.getItems() != null) {
                for (OrderItem item : order.getItems()) {
                    if (shop.getId().equals(item.getShopId()) && item.getProduct() != null) {
                        unitsSold14d.merge(item.getProduct().getId(), (long) item.getQuantity(), Long::sum);
                    }
                }
            }
        }

        List<RestockSuggestionDTO> suggestions = new ArrayList<>();
        for (Product product : productRepository.findByShopIdOrderByNameAsc(shop.getId())) {
            int threshold = product.getLowStockThreshold() == null ? 5 : product.getLowStockThreshold();
            long sold = unitsSold14d.getOrDefault(product.getId(), 0L);
            double velocity = Math.round((sold / 14.0) * 100.0) / 100.0;
            Integer daysRemaining = velocity > 0 ? (int) Math.floor(product.getStockQuantity() / velocity) : null;

            boolean needsRestock = product.getStockQuantity() <= threshold || (daysRemaining != null && daysRemaining <= 7);
            if (!needsRestock) {
                continue;
            }

            int targetStock = Math.max(threshold * 3, (int) Math.ceil(velocity * 14));
            int reorderQty = Math.max(5, targetStock - product.getStockQuantity());
            String urgency = product.getStockQuantity() == 0
                    ? "CRITICAL"
                    : (product.getStockQuantity() <= threshold || (daysRemaining != null && daysRemaining <= 3))
                            ? "HIGH"
                            : "MEDIUM";

            suggestions.add(new RestockSuggestionDTO(
                    product.getId(),
                    product.getName(),
                    product.getSku(),
                    product.getStockQuantity(),
                    threshold,
                    sold,
                    velocity,
                    daysRemaining,
                    reorderQty,
                    urgency
            ));
        }

        suggestions.sort(Comparator.comparingInt(RestockSuggestionDTO::currentStock));
        return suggestions;
    }

    private double roundCurrency(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}

