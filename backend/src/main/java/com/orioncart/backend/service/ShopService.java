package com.orioncart.backend.service;

import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class ShopService {
    @Autowired
    private ShopRepository shopRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ReviewService reviewService;

    public Shop createShop(Shop shop) {
        applyDefaultHours(shop);
        return shopRepository.save(shop);
    }

    public Shop createShopWithOwner(Shop shop, Long ownerId) {
        applyDefaultHours(shop);
        if (ownerId != null && shop.getOwner() == null) {
            User owner = userRepository.findById(ownerId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Owner not found"));
            shop.setOwner(owner);
        }
        return shopRepository.save(shop);
    }

    @Transactional(readOnly = true)
    public List<Shop> getAllShops() {
        return enrichShops(shopRepository.findAll());
    }

    @Transactional(readOnly = true)
    public Page<Shop> getShopsPage(Pageable pageable) {
        Page<Shop> page = shopRepository.findAll(pageable);
        enrichShops(page.getContent());
        return page;
    }

    public List<Shop> getShopsByCategory(String category) {
        return enrichShops(shopRepository.findByCategory(category));
    }

    public Shop getShopById(Long id) {
        return shopRepository.findById(id)
                .map(this::enrichShop)
                .orElse(null);
    }

    public List<Shop> searchByName(String query) {
        return enrichShops(shopRepository.findByNameContainingIgnoreCase(query));
    }

    /**
     * Returns ALL shops owned by the given user.
     * A seller may own multiple shops.
     */
    public List<Shop> getShopsByOwnerId(Long ownerId) {
        return enrichShops(shopRepository.findByOwnerId(ownerId));
    }

    /**
     * Convenience method — returns the first shop of an owner (for backwards-compat callers).
     */
    public Optional<Shop> getShopByOwnerId(Long ownerId) {
        List<Shop> shops = getShopsByOwnerId(ownerId);
        return shops.isEmpty() ? Optional.empty() : Optional.of(shops.get(0));
    }

    public Shop createShopForOwner(Shop shop, Long ownerId) {
        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Owner not found"));
        applyDefaultHours(shop);
        shop.setOwner(owner);
        return shopRepository.save(shop);
    }

    public Shop verifyOwnership(Long shopId, Long userId) {
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));
        if (userId == null || shop.getOwner() == null || !userId.equals(shop.getOwner().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this shop");
        }
        return shop;
    }

    public Shop updateShop(Long id, Shop updateData) {
        return shopRepository.findById(id).map(shop -> {
            if (updateData.getName() != null) shop.setName(updateData.getName());
            if (updateData.getDescription() != null) shop.setDescription(updateData.getDescription());
            if (updateData.getCategory() != null) shop.setCategory(updateData.getCategory());
            if (updateData.getAddress() != null) shop.setAddress(updateData.getAddress());
            if (updateData.getLatitude() != null) shop.setLatitude(updateData.getLatitude());
            if (updateData.getLongitude() != null) shop.setLongitude(updateData.getLongitude());
            if (updateData.getImage() != null) shop.setImage(updateData.getImage());
            if (updateData.getOpenTime() != null) shop.setOpenTime(updateData.getOpenTime());
            if (updateData.getCloseTime() != null) shop.setCloseTime(updateData.getCloseTime());
            if (updateData.getIsOpen() != null) shop.setIsOpen(updateData.getIsOpen());
            return shopRepository.save(shop);
        }).orElseThrow(() -> new IllegalArgumentException("Shop not found with id: " + id));
    }

    private void applyDefaultHours(Shop shop) {
        if (shop.getOpenTime() == null || shop.getOpenTime().isBlank()) {
            shop.setOpenTime("09:00");
        }
        if (shop.getCloseTime() == null || shop.getCloseTime().isBlank()) {
            shop.setCloseTime("21:00");
        }
        if (shop.getIsOpen() == null) {
            shop.setIsOpen(Boolean.TRUE);
        }
    }

    public void deleteShop(Long id) {
        shopRepository.deleteById(id);
    }

    // ── Enrichment helpers ───────────────────────────────────────────────────

    private List<Shop> enrichShops(List<Shop> shops) {
        if (shops == null || shops.isEmpty()) {
            return List.of();
        }

        List<Long> shopIds = shops.stream().map(Shop::getId).toList();
        Map<Long, ReviewService.ShopReviewSnapshot> stats = new LinkedHashMap<>(reviewService.getShopReviewSnapshots(shopIds));
        List<Shop> enriched = new ArrayList<>();
        for (Shop shop : shops) {
            ReviewService.ShopReviewSnapshot snapshot = stats.get(shop.getId());
            shop.setRating(snapshot != null ? snapshot.averageRating() : null);
            shop.setReviewCount(snapshot != null ? (int) snapshot.reviewCount() : 0);
            enriched.add(shop);
        }
        return enriched;
    }

    private Shop enrichShop(Shop shop) {
        if (shop == null) {
            return null;
        }
        ReviewService.ShopReviewSnapshot snapshot = reviewService.getShopReviewSnapshot(shop.getId());
        shop.setRating(snapshot.averageRating());
        shop.setReviewCount((int) snapshot.reviewCount());
        return shop;
    }
}

