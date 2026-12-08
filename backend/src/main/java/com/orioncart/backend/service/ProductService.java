package com.orioncart.backend.service;

import com.orioncart.backend.dto.ProductBulkUploadError;
import com.orioncart.backend.dto.ProductBulkUploadResult;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.StockAdjustmentEvent;
import com.orioncart.backend.model.StockAlertSubscription;
import com.orioncart.backend.repository.ProductRepository;
import com.orioncart.backend.repository.ShopRepository;
import com.orioncart.backend.repository.StockAdjustmentEventRepository;
import com.orioncart.backend.repository.StockAlertSubscriptionRepository;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class ProductService {
    private static final Logger log = LoggerFactory.getLogger(ProductService.class);
    private static final int DEFAULT_LOW_STOCK_THRESHOLD = 5;

    @Autowired
    private ProductRepository productRepository;
    @Autowired
    private ShopRepository shopRepository;

    @Autowired
    private NotificationService notificationService;

    @Autowired
    private StockAlertSubscriptionRepository stockAlertRepository;

    @Autowired(required = false)
    private StockAdjustmentEventRepository stockAdjustmentEventRepository;

    public Product addProduct(Product product) {
        validateProduct(product.getName(), product.getPrice(), product.getStockQuantity());
        product.setShop(resolveShop(product));
        product.setCategory(trimToNull(product.getCategory()));
        product.setDescription(resolveDescription(product));
        product.setSku(normalizeSku(product.getSku()));
        product.setImageUrl(trimToNull(product.getImageUrl()));
        product.setUnitLabel(trimToNull(product.getUnitLabel()));
        product.setMrp(normalizeMrp(product.getMrp(), product.getPrice()));
        product.setLowStockThreshold(normalizeLowStockThreshold(product.getLowStockThreshold()));
        product.setLastStockUpdateAt(LocalDateTime.now());
        Product saved = productRepository.save(product);
        notificationService.notifyLowStockIfNeeded(saved, null);
        return saved;
    }

    public List<Product> getAllProducts() {
        return productRepository.findAll();
    }

    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<Product> getProductsPage(org.springframework.data.domain.Pageable pageable) {
        return productRepository.findAll(pageable);
    }

    @Transactional(readOnly = true)
    public org.springframework.data.domain.Page<Product> searchCatalog(
            String q,
            String category,
            Double minPrice,
            Double maxPrice,
            Boolean inStock,
            Boolean onSale,
            String sortBy,
            org.springframework.data.domain.Pageable pageable) {
        String normalizedQ = q != null && !q.isBlank() ? q.trim().toLowerCase() : null;
        String normalizedCat = category != null && !category.isBlank() && !"all".equalsIgnoreCase(category.trim())
                ? category.trim().toLowerCase()
                : null;

        java.util.Comparator<Product> comparator = buildCatalogComparator(sortBy);
        List<Product> filtered = productRepository.findAll().stream()
                .filter(p -> {
                    if (normalizedQ == null) return true;
                    String name = p.getName() != null ? p.getName().toLowerCase() : "";
                    String desc = p.getDescription() != null ? p.getDescription().toLowerCase() : "";
                    String cat = resolveEffectiveCategory(p).toLowerCase();
                    return name.contains(normalizedQ) || desc.contains(normalizedQ) || cat.contains(normalizedQ);
                })
                .filter(p -> normalizedCat == null || resolveEffectiveCategory(p).equalsIgnoreCase(normalizedCat))
                .filter(p -> minPrice == null || p.getPrice() >= minPrice)
                .filter(p -> maxPrice == null || p.getPrice() <= maxPrice)
                .filter(p -> !Boolean.TRUE.equals(inStock) || p.getOnlineAvailableStock() > 0)
                .filter(p -> !Boolean.TRUE.equals(onSale) || (p.getMrp() != null && p.getMrp() > p.getPrice()))
                .sorted(comparator)
                .toList();

        int start = (int) pageable.getOffset();
        if (start >= filtered.size()) {
            return new org.springframework.data.domain.PageImpl<>(List.of(), pageable, filtered.size());
        }
        int end = Math.min(start + pageable.getPageSize(), filtered.size());
        return new org.springframework.data.domain.PageImpl<>(filtered.subList(start, end), pageable, filtered.size());
    }

    @Transactional(readOnly = true)
    public List<String> getDistinctCategories() {
        java.util.Set<String> categories = new java.util.TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        productRepository.findAll().forEach(p -> {
            String cat = resolveEffectiveCategory(p);
            if (!cat.isBlank()) {
                categories.add(cat);
            }
        });
        shopRepository.findAll().forEach(s -> {
            if (s.getCategory() != null && !s.getCategory().isBlank()) {
                categories.add(s.getCategory().trim());
            }
        });
        return new ArrayList<>(categories);
    }

    @Transactional(readOnly = true)
    public List<Product> getInStockAlternatives(Long productId, int limit) {
        Product target = productRepository.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        String targetCategory = resolveEffectiveCategory(target);
        double targetPrice = target.getPrice();
        int maxResults = Math.max(1, Math.min(12, limit));

        return productRepository.findAll().stream()
                .filter(p -> !p.getId().equals(target.getId()) && p.getOnlineAvailableStock() > 0)
                .sorted(java.util.Comparator
                        .comparing((Product p) -> !targetCategory.isBlank() && targetCategory.equalsIgnoreCase(resolveEffectiveCategory(p)))
                        .reversed()
                        .thenComparingDouble(p -> Math.abs(p.getPrice() - targetPrice)))
                .limit(maxResults)
                .toList();
    }

    private String resolveEffectiveCategory(Product p) {
        if (p.getCategory() != null && !p.getCategory().isBlank()) {
            return p.getCategory().trim();
        }
        if (p.getShop() != null && p.getShop().getCategory() != null && !p.getShop().getCategory().isBlank()) {
            return p.getShop().getCategory().trim();
        }
        return "";
    }

    private java.util.Comparator<Product> buildCatalogComparator(String sortBy) {
        if (sortBy == null) {
            return java.util.Comparator.comparing(Product::getId);
        }
        return switch (sortBy.trim().toLowerCase()) {
            case "price-low" -> java.util.Comparator.comparingDouble(Product::getPrice);
            case "price-high" -> java.util.Comparator.comparingDouble(Product::getPrice).reversed();
            case "newest" -> java.util.Comparator.comparing(Product::getId).reversed();
            default -> java.util.Comparator.comparing(Product::getId);
        };
    }

    public List<Product> getProductsByShop(Long shopId) {
        return productRepository.findByShopIdOrderByNameAsc(shopId);
    }

    public Product updateStock(Long productId, int quantity) {
        if (quantity < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stock quantity cannot be negative");
        }
        Product product = productRepository.findByIdForUpdate(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        int previousStock = product.getStockQuantity();
        log.info("Updating stock for product id {} to {}", productId, quantity);
        product.setStockQuantity(quantity);
        product.setLastStockUpdateAt(LocalDateTime.now());
        Product saved = productRepository.save(product);
        notificationService.notifyLowStockIfNeeded(saved, previousStock);
        notifyRestockSubscribersIfNeeded(saved, previousStock);
        log.info("Stock updated for product id {}", saved.getId());
        return saved;
    }

    public Product updateProduct(Long productId, Product updated) {
        Product product = productRepository.findByIdForUpdate(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        validateProduct(updated.getName(), updated.getPrice(), updated.getStockQuantity());
        int previousStock = product.getStockQuantity();
        product.setName(updated.getName().trim());
        product.setCategory(trimToNull(updated.getCategory()));
        product.setDescription(resolveDescription(updated));
        product.setPrice(updated.getPrice());
        product.setStockQuantity(updated.getStockQuantity());
        product.setSku(normalizeSku(updated.getSku()));
        product.setImageUrl(trimToNull(updated.getImageUrl()));
        product.setUnitLabel(trimToNull(updated.getUnitLabel()));
        product.setMrp(normalizeMrp(updated.getMrp(), updated.getPrice()));
        product.setLowStockThreshold(normalizeLowStockThreshold(updated.getLowStockThreshold()));
        if (updated.getShop() != null && updated.getShop().getId() != null) {
            product.setShop(resolveShop(updated));
        }
        if (previousStock != updated.getStockQuantity() || product.getLastStockUpdateAt() == null) {
            product.setLastStockUpdateAt(LocalDateTime.now());
        }
        Product saved = productRepository.save(product);
        notificationService.notifyLowStockIfNeeded(saved, previousStock);
        notifyRestockSubscribersIfNeeded(saved, previousStock);
        return saved;
    }

    public Product quickUpdateStock(Long productId, int quantity) {
        return updateStock(productId, quantity);
    }

    /**
     * Applies an idempotent relative stock delta (e.g. walk-in counter sale `-2`) safely under row lock,
     * ensuring offline queued store sales never overwrite concurrent online orders.
     */
    public Product adjustStockDelta(Long productId, int delta, String eventId, String reason) {
        if (delta == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stock adjustment delta cannot be zero");
        }
        String normalizedEventId = trimToNull(eventId);
        if (normalizedEventId != null && stockAdjustmentEventRepository != null) {
            var existing = stockAdjustmentEventRepository.findByEventId(normalizedEventId);
            if (existing.isPresent()) {
                return productRepository.findById(productId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
            }
        }

        Product product = productRepository.findByIdForUpdate(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        int previousStock = product.getStockQuantity();
        int nextStock = Math.max(0, previousStock + delta);
        product.setStockQuantity(nextStock);
        product.setLastStockUpdateAt(LocalDateTime.now());
        Product saved = productRepository.save(product);

        if (normalizedEventId != null && stockAdjustmentEventRepository != null) {
            StockAdjustmentEvent event = new StockAdjustmentEvent();
            event.setEventId(normalizedEventId);
            event.setProductId(productId);
            event.setDelta(delta);
            event.setReason(trimToNull(reason) != null ? trimToNull(reason) : "WALK_IN_SALE");
            event.setPreviousStock(previousStock);
            event.setResultingStock(nextStock);
            stockAdjustmentEventRepository.save(event);
        }

        notificationService.notifyLowStockIfNeeded(saved, previousStock);
        notifyRestockSubscribersIfNeeded(saved, previousStock);
        return saved;
    }

    public Product updateOfflineReserve(Long productId, int offlineReserve) {
        if (offlineReserve < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Offline reserve cannot be negative");
        }
        Product product = productRepository.findByIdForUpdate(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        product.setOfflineReserve(offlineReserve);
        product.setLastStockUpdateAt(LocalDateTime.now());
        return productRepository.save(product);
    }

    public ProductBulkUploadResult processBulkUpload(MultipartFile file, Long shopId) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "CSV file is required");
        }
        if (shopId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shop id is required");
        }
        Shop shop = shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));

        List<ProductBulkUploadError> errors = new ArrayList<>();
        int totalRows = 0;
        int successCount = 0;

        try (
                BufferedReader reader = new BufferedReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8));
                CSVParser parser = CSVFormat.DEFAULT.builder()
                        .setHeader()
                        .setSkipHeaderRecord(true)
                        .setIgnoreEmptyLines(true)
                        .setTrim(true)
                        .build()
                        .parse(reader)
        ) {
            for (CSVRecord record : parser) {
                totalRows += 1;
                int rowNumber = totalRows + 1;
                String sku = trimToNull(readCell(record, "SKU", "sku"));
                try {
                    String name = requireCell(record, "Product Name", "product_name", "name");
                    double price = parsePrice(requireCell(record, "Price", "price"));
                    int quantity = parseQuantity(requireCell(record, "Quantity", "quantity", "stock", "stock_qty", "stockQuantity"));
                    String category = trimToNull(readCell(record, "Category", "category"));
                    String description = trimToNull(readCell(record, "Description", "description"));
                    String imageUrl = trimToNull(readCell(record, "Image URL", "image_url", "imageUrl", "image"));
                    String unitLabel = trimToNull(readCell(record, "Unit", "unit_label", "unitLabel", "packSize"));
                    String mrpCell = trimToNull(readCell(record, "MRP", "mrp"));
                    String thresholdCell = trimToNull(readCell(record, "Low Stock Threshold", "low_stock_threshold", "lowStockThreshold"));

                    Product product = findExistingProductForUpload(shopId, sku).orElseGet(Product::new);
                    Integer previousStock = product.getId() == null ? null : product.getStockQuantity();
                    product.setShop(shop);
                    product.setSku(sku);
                    product.setName(name.trim());
                    product.setCategory(category);
                    product.setDescription(description != null ? description : category);
                    product.setPrice(price);
                    product.setStockQuantity(quantity);
                    product.setUnitLabel(unitLabel);
                    product.setMrp(normalizeMrp(parseOptionalDouble(mrpCell), price));
                    product.setLowStockThreshold(normalizeLowStockThreshold(parseOptionalInteger(thresholdCell)));
                    product.setImageUrl(imageUrl);
                    product.setLastStockUpdateAt(LocalDateTime.now());
                    Product saved = productRepository.save(product);
                    notificationService.notifyLowStockIfNeeded(saved, previousStock);
                    notifyRestockSubscribersIfNeeded(saved, previousStock);
                    successCount += 1;
                } catch (IllegalArgumentException ex) {
                    errors.add(new ProductBulkUploadError(rowNumber, sku, ex.getMessage()));
                }
            }
        } catch (IOException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Failed to read CSV file");
        }

        return new ProductBulkUploadResult(totalRows, successCount, errors.size(), errors);
    }

    public byte[] getCsvTemplate() {
        StringBuilder csv = new StringBuilder();
        csv.append("SKU,Product Name,Price,Quantity,Category,Low Stock Threshold,Image URL,Description\n");
        csv.append("GRC-1001,Amul Milk 1L,64,20,Dairy,5,https://example.com/amul-milk.jpg,Fresh toned milk\n");
        csv.append("GRC-1002,Ashirvaad Atta 5kg,289,12,Grocery,6,https://example.com/atta.jpg,Whole wheat flour\n");
        csv.append("MED-2001,Paracetamol 500mg,32,40,Pharmacy,10,,10 tablet strip\n");
        csv.append("ELC-3001,USB-C Cable 1m,199,15,Electronics,4,,Braided fast charging cable\n");
        csv.append("BKR-4001,Brown Bread,45,18,Bakery,5,,Fresh baked today\n");
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    public void deleteProduct(Long productId) {
        if (!productRepository.existsById(productId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found");
        }
        productRepository.deleteById(productId);
    }

    public Product verifyProductOwnership(Long productId, Long ownerId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        Shop shop = product.getShop();
        if (ownerId == null || shop == null || shop.getOwner() == null || !ownerId.equals(shop.getOwner().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this product's shop");
        }
        return product;
    }

    public boolean subscribeStockAlert(Long productId, Long userId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
        if (product.getStockQuantity() > 0) {
            return false;
        }
        StockAlertSubscription sub = stockAlertRepository.findByProductIdAndUserId(productId, userId)
                .orElseGet(StockAlertSubscription::new);
        sub.setProductId(productId);
        sub.setUserId(userId);
        sub.setNotifiedAt(null);
        if (sub.getCreatedAt() == null) {
            sub.setCreatedAt(LocalDateTime.now());
        }
        stockAlertRepository.save(sub);
        return true;
    }

    @Transactional(readOnly = true)
    public boolean isSubscribedToStockAlert(Long productId, Long userId) {
        return stockAlertRepository.findByProductIdAndUserId(productId, userId)
                .map(sub -> sub.getNotifiedAt() == null)
                .orElse(false);
    }

    private void notifyRestockSubscribersIfNeeded(Product saved, Integer previousStock) {
        if (stockAlertRepository == null || saved == null || saved.getStockQuantity() <= 0) {
            return;
        }
        if (previousStock != null && previousStock > 0) {
            return;
        }
        List<StockAlertSubscription> waiting = stockAlertRepository.findByProductIdAndNotifiedAtIsNull(saved.getId());
        if (waiting.isEmpty()) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        String shopLink = saved.getShop() != null ? "/shop/" + saved.getShop().getId() : "/products";
        for (StockAlertSubscription sub : waiting) {
            notificationService.createNotification(
                    sub.getUserId(),
                    NotificationService.TYPE_STOCK_RESTOCKED,
                    "Back in stock: " + saved.getName(),
                    "\"" + saved.getName() + "\" is available again (" + saved.getStockQuantity() + " in stock).",
                    shopLink
            );
            sub.setNotifiedAt(now);
        }
        stockAlertRepository.saveAll(waiting);
    }

    private Double normalizeMrp(Double mrp, double price) {
        if (mrp == null || mrp <= price) {
            return null;
        }
        return mrp;
    }

    private Double parseOptionalDouble(String value) {
        if (value == null) {
            return null;
        }
        try {
            return Double.parseDouble(value);
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("MRP is invalid");
        }
    }

    private void validateProduct(String name, double price, int stockQuantity) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Product name is required");
        }
        if (price < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Price cannot be negative");
        }
        if (stockQuantity < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stock quantity cannot be negative");
        }
    }

    private Shop resolveShop(Product product) {
        if (product.getShop() == null || product.getShop().getId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shop id is required");
        }
        Long shopId = product.getShop().getId();
        return shopRepository.findById(shopId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop not found"));
    }

    private Optional<Product> findExistingProductForUpload(Long shopId, String sku) {
        if (sku == null || sku.isBlank()) {
            return Optional.empty();
        }
        return productRepository.findByShopIdAndSkuIgnoreCase(shopId, sku);
    }

    private String resolveDescription(Product product) {
        String description = trimToNull(product.getDescription());
        if (description != null) {
            return description;
        }
        return trimToNull(product.getCategory());
    }

    private String normalizeSku(String sku) {
        String normalized = trimToNull(sku);
        return normalized == null ? null : normalized.toUpperCase();
    }

    private Integer normalizeLowStockThreshold(Integer lowStockThreshold) {
        if (lowStockThreshold == null || lowStockThreshold < 0) {
            return DEFAULT_LOW_STOCK_THRESHOLD;
        }
        return lowStockThreshold;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private String readCell(CSVRecord record, String... headers) {
        for (String header : headers) {
            if (record.isMapped(header)) {
                String value = trimToNull(record.get(header));
                if (value != null) {
                    return value;
                }
            }
        }
        return null;
    }

    private String requireCell(CSVRecord record, String... headers) {
        String value = readCell(record, headers);
        if (value == null) {
            throw new IllegalArgumentException(headers[0] + " is required");
        }
        return value;
    }

    private double parsePrice(String value) {
        try {
            double price = Double.parseDouble(value);
            if (price < 0) {
                throw new IllegalArgumentException("Price cannot be negative");
            }
            return price;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Price is invalid");
        }
    }

    private int parseQuantity(String value) {
        try {
            int quantity = Integer.parseInt(value);
            if (quantity < 0) {
                throw new IllegalArgumentException("Quantity cannot be negative");
            }
            return quantity;
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Quantity is invalid");
        }
    }

    private Integer parseOptionalInteger(String value) {
        if (value == null) {
            return null;
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Low stock threshold is invalid");
        }
    }
}

