package com.orioncart.backend.service;

import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.StoreHold;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.StoreHoldRepository;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class StoreHoldService {

    public static final int HOLD_WINDOW_MINUTES = 15;

    @Autowired private StoreHoldRepository storeHoldRepository;
    @Autowired private ProductRepository productRepository;
    @Autowired private ShopRepository shopRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private NotificationService notificationService;

    public Map<String, Object> requestHold(Long customerId, Long productId, int quantity, String note) {
        expireStaleHolds();
        int qty = Math.max(1, Math.min(5, quantity));
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        Shop shop = product.getShop();
        if (shop == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product is not linked to a store");
        }

        StoreHold hold = new StoreHold();
        hold.setProductId(productId);
        hold.setShopId(shop.getId());
        hold.setCustomerId(customerId);
        hold.setQuantity(qty);
        hold.setStatus(StoreHold.HoldStatus.PENDING_CHECK);
        hold.setNote(note != null ? note.trim() : null);
        hold.setCreatedAt(LocalDateTime.now());
        hold.setExpiresAt(LocalDateTime.now().plusMinutes(HOLD_WINDOW_MINUTES));

        StoreHold saved = storeHoldRepository.save(hold);
        if (shop.getOwner() != null && shop.getOwner().getId() != null) {
            notificationService.createNotification(
                    shop.getOwner().getId(),
                    NotificationService.TYPE_LOW_STOCK,
                    "Store shelf check requested",
                    "A nearby customer asked if \"" + product.getName() + "\" (x" + qty + ") is available on the shelf to hold for 15 min.",
                    "/seller"
            );
        }
        return toMap(saved, product, shop);
    }

    public List<Map<String, Object>> getCustomerHolds(Long customerId) {
        expireStaleHolds();
        return storeHoldRepository.findByCustomerIdOrderByCreatedAtDesc(customerId).stream()
                .map(this::enrichHold)
                .toList();
    }

    public List<Map<String, Object>> getShopHolds(Long shopId) {
        expireStaleHolds();
        return storeHoldRepository.findByShopIdOrderByCreatedAtDesc(shopId).stream()
                .map(this::enrichHold)
                .toList();
    }

    public Map<String, Object> confirmHold(Long holdId, Long sellerUserId) {
        expireStaleHolds();
        StoreHold hold = storeHoldRepository.findById(holdId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hold request not found"));
        Shop shop = verifyShopOwner(hold.getShopId(), sellerUserId);
        if (hold.getStatus() != StoreHold.HoldStatus.PENDING_CHECK) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hold request is already " + hold.getStatus());
        }

        Product product = productRepository.findByIdForUpdate(hold.getProductId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        if (product.getStockQuantity() > 0) {
            product.setStockQuantity(Math.max(0, product.getStockQuantity() - hold.getQuantity()));
        }
        product.setLastStockUpdateAt(LocalDateTime.now());
        productRepository.save(product);

        hold.setStatus(StoreHold.HoldStatus.CONFIRMED);
        hold.setResolvedAt(LocalDateTime.now());
        hold.setExpiresAt(LocalDateTime.now().plusMinutes(HOLD_WINDOW_MINUTES));
        StoreHold saved = storeHoldRepository.save(hold);

        notificationService.createNotification(
                hold.getCustomerId(),
                NotificationService.TYPE_STOCK_RESTOCKED,
                "Item held at " + shop.getName() + " for 15 min!",
                "\"" + product.getName() + "\" (x" + hold.getQuantity() + ") is confirmed on the shelf and reserved for pickup for the next 15 minutes.",
                "/account"
        );
        return toMap(saved, product, shop);
    }

    public Map<String, Object> rejectHold(Long holdId, Long sellerUserId) {
        expireStaleHolds();
        StoreHold hold = storeHoldRepository.findById(holdId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hold request not found"));
        Shop shop = verifyShopOwner(hold.getShopId(), sellerUserId);
        if (hold.getStatus() != StoreHold.HoldStatus.PENDING_CHECK) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hold request is already " + hold.getStatus());
        }

        Product product = productRepository.findByIdForUpdate(hold.getProductId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        product.setStockQuantity(0);
        product.setOfflineReserve(0);
        product.setLastStockUpdateAt(LocalDateTime.now());
        productRepository.save(product);

        hold.setStatus(StoreHold.HoldStatus.REJECTED);
        hold.setResolvedAt(LocalDateTime.now());
        StoreHold saved = storeHoldRepository.save(hold);

        notificationService.createNotification(
                hold.getCustomerId(),
                NotificationService.TYPE_ORDER_STATUS,
                "Out of shelf stock at " + shop.getName(),
                "\"" + product.getName() + "\" is confirmed empty on the shelf right now. Browse in-stock nearby stores before traveling.",
                "/products"
        );
        return toMap(saved, product, shop);
    }

    private void expireStaleHolds() {
        LocalDateTime now = LocalDateTime.now();
        for (StoreHold.HoldStatus active : List.of(StoreHold.HoldStatus.PENDING_CHECK, StoreHold.HoldStatus.CONFIRMED)) {
            List<StoreHold> list = storeHoldRepository.findByStatusOrderByCreatedAtAsc(active);
            for (StoreHold hold : list) {
                if (hold.getExpiresAt() != null && now.isAfter(hold.getExpiresAt())) {
                    if (active == StoreHold.HoldStatus.CONFIRMED) {
                        productRepository.findByIdForUpdate(hold.getProductId()).ifPresent(prod -> {
                            prod.setStockQuantity(prod.getStockQuantity() + hold.getQuantity());
                            prod.setLastStockUpdateAt(now);
                            productRepository.save(prod);
                        });
                    }
                    hold.setStatus(StoreHold.HoldStatus.EXPIRED);
                    hold.setResolvedAt(now);
                    storeHoldRepository.save(hold);
                }
            }
        }
    }

    private Shop verifyShopOwner(Long shopId, Long sellerUserId) {
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));
        if (sellerUserId == null || shop.getOwner() == null || !sellerUserId.equals(shop.getOwner().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this store");
        }
        return shop;
    }

    private Map<String, Object> enrichHold(StoreHold hold) {
        Product product = productRepository.findById(hold.getProductId()).orElse(null);
        Shop shop = shopRepository.findById(hold.getShopId()).orElse(null);
        return toMap(hold, product, shop);
    }

    private Map<String, Object> toMap(StoreHold hold, Product product, Shop shop) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", hold.getId());
        dto.put("productId", hold.getProductId());
        dto.put("productName", product != null ? product.getName() : "Item #" + hold.getProductId());
        dto.put("shopId", hold.getShopId());
        dto.put("shopName", shop != null ? shop.getName() : "Local Store");
        dto.put("customerId", hold.getCustomerId());
        dto.put("customerName", userRepository.findById(hold.getCustomerId())
                .map(u -> u.getName() != null && !u.getName().isBlank() ? u.getName() : u.getEmail())
                .orElse("Customer"));
        dto.put("quantity", hold.getQuantity());
        dto.put("status", hold.getStatus().name());
        dto.put("note", hold.getNote());
        dto.put("expiresAt", hold.getExpiresAt());
        dto.put("createdAt", hold.getCreatedAt());
        dto.put("resolvedAt", hold.getResolvedAt());
        return dto;
    }
}
