package com.orioncart.backend.service;

import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class RecommendationService {

    @Autowired private ProductRepository productRepository;
    @Autowired private OrderRepository orderRepository;

    public List<Product> getRecommendationsForProduct(Long productId, int limit) {
        int cap = Math.max(1, Math.min(limit, 12));
        Product target = productRepository.findById(productId).orElse(null);
        if (target == null) {
            return List.of();
        }

        Map<Long, Integer> coOccurrence = new LinkedHashMap<>();
        for (Order order : orderRepository.findAll()) {
            if (order.getItems() == null) continue;
            boolean containsTarget = order.getItems().stream()
                    .anyMatch(it -> it.getProduct() != null && productId.equals(it.getProduct().getId()));
            if (!containsTarget) continue;

            for (OrderItem item : order.getItems()) {
                if (item.getProduct() != null && !productId.equals(item.getProduct().getId())) {
                    coOccurrence.merge(item.getProduct().getId(), 1, Integer::sum);
                }
            }
        }

        List<Product> results = new ArrayList<>();
        coOccurrence.entrySet().stream()
                .sorted(Map.Entry.<Long, Integer>comparingByValue().reversed())
                .map(entry -> productRepository.findById(entry.getKey()).orElse(null))
                .filter(p -> p != null && p.getStockQuantity() > 0)
                .limit(cap)
                .forEach(results::add);

        if (results.size() < cap) {
            List<Product> fallback = productRepository.findAll().stream()
                    .filter(p -> !productId.equals(p.getId()) && p.getStockQuantity() > 0)
                    .filter(p -> results.stream().noneMatch(r -> r.getId().equals(p.getId())))
                    .sorted(Comparator
                            .comparing((Product p) -> target.getCategory() != null && target.getCategory().equalsIgnoreCase(p.getCategory()) ? 0 : 1)
                            .thenComparing((Product p) -> target.getShop() != null && p.getShop() != null && target.getShop().getId().equals(p.getShop().getId()) ? 0 : 1)
                            .thenComparing(Product::getName, Comparator.nullsLast(String::compareToIgnoreCase)))
                    .limit(cap - results.size())
                    .toList();
            results.addAll(fallback);
        }

        return results;
    }

    public List<Product> getGeneralRecommendations(int limit) {
        int cap = Math.max(1, Math.min(limit, 12));
        Map<Long, Integer> popularity = new LinkedHashMap<>();
        for (Order order : orderRepository.findAll()) {
            if (order.getStatus() == Order.OrderStatus.CANCELLED || order.getItems() == null) continue;
            for (OrderItem item : order.getItems()) {
                if (item.getProduct() != null) {
                    popularity.merge(item.getProduct().getId(), item.getQuantity(), Integer::sum);
                }
            }
        }

        List<Product> results = new ArrayList<>();
        popularity.entrySet().stream()
                .sorted(Map.Entry.<Long, Integer>comparingByValue().reversed())
                .map(entry -> productRepository.findById(entry.getKey()).orElse(null))
                .filter(p -> p != null && p.getStockQuantity() > 0)
                .limit(cap)
                .forEach(results::add);

        if (results.size() < cap) {
            productRepository.findAll().stream()
                    .filter(p -> p.getStockQuantity() > 0)
                    .filter(p -> results.stream().noneMatch(r -> r.getId().equals(p.getId())))
                    .limit(cap - results.size())
                    .forEach(results::add);
        }
        return results;
    }
}
