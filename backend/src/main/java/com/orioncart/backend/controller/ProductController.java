package com.orioncart.backend.controller;

import com.orioncart.backend.dto.NearbyProductSearchResult;
import com.orioncart.backend.dto.ProductBulkUploadResult;
import com.orioncart.backend.dto.QuickStockUpdateRequest;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.service.DiscoveryService;
import com.orioncart.backend.service.ProductService;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.ShopService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/products")
public class ProductController {
    @Autowired
    private ProductService productService;

    @Autowired
    private AuthService authService;

    @Autowired
    private DiscoveryService discoveryService;

    @Autowired
    private ShopService shopService;

    @Autowired
    private com.orioncart.backend.service.RecommendationService recommendationService;

    @GetMapping("/{id}/recommendations")
    public List<Product> getRecommendations(
            @PathVariable("id") Long id,
            @RequestParam(defaultValue = "4") int limit) {
        return recommendationService.getRecommendationsForProduct(id, limit);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Product addProduct(@RequestHeader(value = "X-Auth-Token", required = false) String token, @RequestBody Product product) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        Long targetShopId = product != null && product.getShop() != null ? product.getShop().getId() : null;
        if (targetShopId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shop id is required");
        }
        shopService.verifyOwnership(targetShopId, callerId);
        return productService.addProduct(product);
    }

    @GetMapping
    public ResponseEntity<List<Product>> getAllProducts(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(required = false) Boolean inStock,
            @RequestParam(required = false) Boolean onSale,
            @RequestParam(required = false) String sortBy) {
        boolean hasFilter = (q != null && !q.isBlank())
                || (category != null && !category.isBlank() && !"all".equalsIgnoreCase(category.trim()))
                || minPrice != null
                || maxPrice != null
                || Boolean.TRUE.equals(inStock)
                || Boolean.TRUE.equals(onSale)
                || (sortBy != null && !sortBy.isBlank() && !"popular".equalsIgnoreCase(sortBy.trim()));

        if (page != null || hasFilter) {
            int p = Math.max(0, page == null ? 0 : page);
            int s = Math.min(100, Math.max(1, size == null ? (page != null ? 20 : 100) : size));
            var result = productService.searchCatalog(
                    q, category, minPrice, maxPrice, inStock, onSale, sortBy,
                    org.springframework.data.domain.PageRequest.of(p, s)
            );
            return ResponseEntity.ok()
                    .header("X-Total-Count", String.valueOf(result.getTotalElements()))
                    .header("X-Total-Pages", String.valueOf(Math.max(1, result.getTotalPages())))
                    .body(result.getContent());
        }
        return ResponseEntity.ok(productService.getAllProducts());
    }

    @GetMapping("/categories")
    public List<String> getProductCategories() {
        return productService.getDistinctCategories();
    }

    @GetMapping("/{id}/alternatives")
    public List<Product> getInStockAlternatives(
            @PathVariable("id") Long id,
            @RequestParam(defaultValue = "4") int limit) {
        return productService.getInStockAlternatives(id, limit);
    }

    @GetMapping("/shop/{shopId}")
    public List<Product> getProductsByShop(@PathVariable("shopId") Long shopId) {
        return productService.getProductsByShop(shopId);
    }

    @GetMapping("/search")
    public List<NearbyProductSearchResult> searchNearbyProducts(
            @RequestParam("q") String query,
            @RequestParam double lat,
            @RequestParam(required = false) Double lon,
            @RequestParam(required = false) Double lng,
            @RequestParam(defaultValue = "5") double radiusKm,
            @RequestParam(required = false) String categories
    ) {
        return discoveryService.searchNearbyProducts(query, lat, resolveLongitude(lon, lng), radiusKm, categories);
    }

    @GetMapping("/csv-template")
    public ResponseEntity<byte[]> downloadCsvTemplate() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=orioncart-product-template.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(productService.getCsvTemplate());
    }

    @PutMapping("/{id}")
    public ResponseEntity<Product> updateProduct(@RequestHeader(value = "X-Auth-Token", required = false) String token, @PathVariable("id") Long id, @RequestBody Product product) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        productService.verifyProductOwnership(id, callerId);
        if (product != null && product.getShop() != null && product.getShop().getId() != null) {
            shopService.verifyOwnership(product.getShop().getId(), callerId);
        }
        return ResponseEntity.ok(productService.updateProduct(id, product));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteProduct(@RequestHeader(value = "X-Auth-Token", required = false) String token, @PathVariable("id") Long id) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        productService.verifyProductOwnership(id, callerId);
        productService.deleteProduct(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping(value = "/bulk-upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ProductBulkUploadResult bulkUpload(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestParam("file") MultipartFile file,
            @RequestParam("shopId") Long shopId
    ) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        shopService.verifyOwnership(shopId, callerId);
        return productService.processBulkUpload(file, shopId);
    }

    @PutMapping("/{id}/stock")
    public Product updateStock(@RequestHeader(value = "X-Auth-Token", required = false) String token, @PathVariable("id") Long id, @RequestParam int quantity) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        productService.verifyProductOwnership(id, callerId);
        return productService.updateStock(id, quantity);
    }

    @PutMapping("/{id}/quick-stock-update")
    public Product quickUpdateStock(@RequestHeader(value = "X-Auth-Token", required = false) String token, @PathVariable("id") Long id, @RequestBody QuickStockUpdateRequest request) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        productService.verifyProductOwnership(id, callerId);
        if (request == null || request.quantity() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Quantity is required");
        }
        return productService.quickUpdateStock(id, request.quantity());
    }

    @PostMapping("/{id}/walk-in-sale")
    public Product recordWalkInSale(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable("id") Long id,
            @RequestBody Map<String, Object> body) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        productService.verifyProductOwnership(id, callerId);
        if (body == null || body.get("delta") == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stock delta is required");
        }
        int delta = ((Number) body.get("delta")).intValue();
        String eventId = body.get("eventId") != null ? body.get("eventId").toString() : null;
        String reason = body.get("reason") != null ? body.get("reason").toString() : "WALK_IN_SALE";
        return productService.adjustStockDelta(id, delta, eventId, reason);
    }

    @PutMapping("/{id}/reserve")
    public Product updateOfflineReserve(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable("id") Long id,
            @RequestBody Map<String, Object> body) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        productService.verifyProductOwnership(id, callerId);
        if (body == null || body.get("offlineReserve") == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "offlineReserve is required");
        }
        int reserve = ((Number) body.get("offlineReserve")).intValue();
        return productService.updateOfflineReserve(id, reserve);
    }

    @PostMapping("/{id}/notify-me")
    public Map<String, Object> subscribeStockAlert(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable("id") Long id) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        boolean subscribed = productService.subscribeStockAlert(id, callerId);
        return Map.of("productId", id, "subscribed", subscribed);
    }

    @GetMapping("/{id}/notify-me")
    public Map<String, Object> getStockAlertStatus(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable("id") Long id) {
        Long callerId = authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
        return Map.of("productId", id, "subscribed", productService.isSubscribedToStockAlert(id, callerId));
    }

    private double resolveLongitude(Double lon, Double lng) {
        if (lon != null) {
            return lon;
        }
        if (lng != null) {
            return lng;
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Longitude is required");
    }
}

