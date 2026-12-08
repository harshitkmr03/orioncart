package com.orioncart.backend.config;

import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.OrderItem;
import com.orioncart.backend.model.OutboxEvent;
import com.orioncart.backend.model.Product;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.OrderRepository;
import com.orioncart.backend.repository.OutboxEventRepository;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Seeds demo users, shops, distinct product media, and sample buyer orders for local development.
 */
@Component
@ConditionalOnProperty(name = "app.demo-seed.enabled", havingValue = "true")
public class DataSeeder implements CommandLineRunner {

        private static final Map<String, String> DEMO_SHOP_IMAGES = Map.of(
                        "Sharma General Store", "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1000&q=80",
                        "City Medico", "https://images.unsplash.com/photo-1631549916768-4119b2e5f926?auto=format&fit=crop&w=1000&q=80",
                        "Fresh Bakes", "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=1000&q=80",
                        "Amul Milk Parlour", "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=1000&q=80",
                        "Trends Boutique", "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1000&q=80",
                        "Electro World", "https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=1000&q=80",
                        "A to Z Store", "https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=1000&q=80"
        );

        private static final Map<String, String> DEMO_PRODUCT_IMAGES = Map.ofEntries(
                        Map.entry("Milk 1L", "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Whole Wheat Bread", "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Paracetamol 500mg", "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Cough Syrup 100ml", "https://images.unsplash.com/photo-1471864190281-a93a3070b6de?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Chocolate Cake 500g", "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Fresh Milk 1L", "https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Butter 500g", "https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Cotton T-Shirt", "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Denim Jeans", "https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Wireless Mouse", "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Bluetooth Earbuds", "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Notebook", "https://images.unsplash.com/photo-1531346878377-a5be20888e57?auto=format&fit=crop&w=800&q=80"),
                        Map.entry("Pen Set", "https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=800&q=80")
        );

        private static final Map<String, String> DEMO_SHOP_ADDRESSES = Map.of(
                        "Sharma General Store", "12 MG Road, Palasia, Indore",
                        "City Medico", "28 Rajwada Square, Indore",
                        "Fresh Bakes", "45 Vijay Nagar, Indore",
                        "Amul Milk Parlour", "18 Sapna Sangeeta Road, Indore",
                        "Trends Boutique", "90 New Palasia, Indore",
                        "Electro World", "74 Bhawarkua Main Road, Indore",
                        "A to Z Store", "105 Annapurna Road, Indore"
        );

        private static final Map<String, String> DEMO_PRODUCT_DESCRIPTIONS = Map.ofEntries(
                        Map.entry("Milk 1L", "Farm-fresh homogenized full-cream milk delivered chilled every morning."),
                        Map.entry("Whole Wheat Bread", "Soft daily-baked 100% whole wheat sandwich loaf."),
                        Map.entry("Paracetamol 500mg", "Fast relief fever and pain tablets (strip of 10)."),
                        Map.entry("Cough Syrup 100ml", "Soothing herbal relief for dry and wet cough."),
                        Map.entry("Chocolate Cake 500g", "Rich Belgian dark chocolate truffle celebration cake."),
                        Map.entry("Fresh Milk 1L", "Pasteurized standardized toned milk sourced daily."),
                        Map.entry("Butter 500g", "Creamy salted table butter ideal for toast and baking."),
                        Map.entry("Cotton T-Shirt", "100% combed breathable cotton crew-neck tee."),
                        Map.entry("Denim Jeans", "Slim-straight stretch washed denim jeans."),
                        Map.entry("Wireless Mouse", "2.4 GHz silent ergonomic wireless mouse with USB receiver."),
                        Map.entry("Bluetooth Earbuds", "Low-latency TWS earbuds with 24h charging case."),
                        Map.entry("Notebook", "Ruled A4 hardcover spiral notebook (180 pages)."),
                        Map.entry("Pen Set", "Pack of 5 smooth 0.7mm waterproof gel pens.")
        );

        private final Logger log = LoggerFactory.getLogger(DataSeeder.class);
        private final UserRepository userRepository;
        private final com.orioncart.backend.repository.ShopRepository shopRepository;
        private final com.orioncart.backend.repository.ProductRepository productRepository;
        private final OrderRepository orderRepository;
        private final OutboxEventRepository outboxEventRepository;
        private final org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;
        private final String demoPassword;

        public DataSeeder(UserRepository userRepository,
                        com.orioncart.backend.repository.ShopRepository shopRepository,
                        com.orioncart.backend.repository.ProductRepository productRepository,
                        OrderRepository orderRepository,
                        OutboxEventRepository outboxEventRepository,
                        org.springframework.jdbc.core.JdbcTemplate jdbcTemplate,
                        @Value("${app.demo-seed.password:password}") String demoPassword) {
                this.userRepository = userRepository;
                this.shopRepository = shopRepository;
                this.productRepository = productRepository;
                this.orderRepository = orderRepository;
                this.outboxEventRepository = outboxEventRepository;
                this.jdbcTemplate = jdbcTemplate;
                this.demoPassword = demoPassword;
        }

        @Override
        @Transactional
        public void run(String... args) throws Exception {
                try {
                        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50)");
                        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50)");
                        jdbcTemplate.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS loyalty_points_redeemed INTEGER DEFAULT 0");
                        jdbcTemplate.execute("ALTER TABLE product ADD COLUMN IF NOT EXISTS offline_reserve INTEGER NOT NULL DEFAULT 0");
                        log.info("Schema verified: orders & product tables updated.");
                } catch (Exception e) {
                        log.warn("Orders table column verification note: {}", e.getMessage());
                }

                log.info("Ensuring sample users with valid credentials exist...");

                org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder encoder = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();

                // Upsert seller
                User seller = userRepository.findByEmail("seller").orElseGet(() -> {
                        User u = new User();
                        u.setEmail("seller");
                        u.setRole(User.Role.SHOPKEEPER);
                        return u;
                });
                seller.setPassword(encoder.encode(demoPassword));
                if (seller.getReferralCode() == null || seller.getReferralCode().isBlank()) {
                        seller.setReferralCode("LC-SELLE01");
                }
                userRepository.save(seller);

                // Upsert buyer
                User buyer = userRepository.findByEmail("buyer").orElseGet(() -> {
                        User u = new User();
                        u.setEmail("buyer");
                        u.setRole(User.Role.CUSTOMER);
                        return u;
                });
                buyer.setPassword(encoder.encode(demoPassword));
                if (buyer.getReferralCode() == null || buyer.getReferralCode().isBlank()) {
                        buyer.setReferralCode("LC-BUYER01");
                }
                userRepository.save(buyer);

                // Upsert admin
                User admin = userRepository.findByEmail("admin").orElseGet(() -> {
                        User u = new User();
                        u.setEmail("admin");
                        u.setName("Platform Admin");
                        u.setRole(User.Role.ADMIN);
                        return u;
                });
                admin.setPassword(encoder.encode(demoPassword));
                if (admin.getReferralCode() == null || admin.getReferralCode().isBlank()) {
                        admin.setReferralCode("LC-ADMIN01");
                }
                userRepository.save(admin);

                // Upsert driver
                User driver = userRepository.findByEmail("driver").orElseGet(() -> {
                        User u = new User();
                        u.setEmail("driver");
                        u.setName("Orion Express Rider");
                        u.setRole(User.Role.DRIVER);
                        return u;
                });
                driver.setPassword(encoder.encode(demoPassword));
                if (driver.getReferralCode() == null || driver.getReferralCode().isBlank()) {
                        driver.setReferralCode("LC-DRIVE01");
                }
                userRepository.save(driver);

                // Ensure at least one shop exists for demo purposes (backend model)
                if (shopRepository.count() == 0) {
                        log.info("Seeding shops and products near the user's default location (Indore)...");

                        // Shop 1: Grocery
                        com.orioncart.backend.model.Shop shop1 = new com.orioncart.backend.model.Shop();
                        shop1.setName("Sharma General Store");
                        shop1.setCategory("Grocery");
                        shop1.setLatitude(22.7196);
                        shop1.setLongitude(75.8577);
                        shop1.setOwner(seller);
                        shopRepository.save(shop1);

                        com.orioncart.backend.model.Product p1 = new com.orioncart.backend.model.Product();
                        p1.setName("Milk 1L");
                        p1.setPrice(65.0);
                        p1.setStockQuantity(50);
                        p1.setShop(shop1);
                        productRepository.save(p1);

                        com.orioncart.backend.model.Product p2 = new com.orioncart.backend.model.Product();
                        p2.setName("Whole Wheat Bread");
                        p2.setPrice(40.0);
                        p2.setStockQuantity(20);
                        p2.setShop(shop1);
                        productRepository.save(p2);

                        // Shop 2: Pharmacy
                        com.orioncart.backend.model.Shop shop2 = new com.orioncart.backend.model.Shop();
                        shop2.setName("City Medico");
                        shop2.setCategory("Pharmacy");
                        shop2.setLatitude(22.7210); // Slightly north
                        shop2.setLongitude(75.8590); // Slightly east
                        shop2.setOwner(seller);
                        shopRepository.save(shop2);

                        com.orioncart.backend.model.Product p3 = new com.orioncart.backend.model.Product();
                        p3.setName("Paracetamol 500mg");
                        p3.setPrice(20.0);
                        p3.setStockQuantity(100);
                        p3.setShop(shop2);
                        productRepository.save(p3);

                        com.orioncart.backend.model.Product p4 = new com.orioncart.backend.model.Product();
                        p4.setName("Cough Syrup 100ml");
                        p4.setPrice(120.0);
                        p4.setStockQuantity(15);
                        p4.setShop(shop2);
                        productRepository.save(p4);

                        // Shop 3: Bakery
                        com.orioncart.backend.model.Shop shop3 = new com.orioncart.backend.model.Shop();
                        shop3.setName("Fresh Bakes");
                        shop3.setCategory("Bakery");
                        shop3.setLatitude(22.7180); // Slightly south
                        shop3.setLongitude(75.8560); // Slightly west
                        shop3.setOwner(seller);
                        shopRepository.save(shop3);

                        com.orioncart.backend.model.Product p5 = new com.orioncart.backend.model.Product();
                        p5.setName("Chocolate Cake 500g");
                        p5.setPrice(450.0);
                        p5.setStockQuantity(5);
                        p5.setShop(shop3);
                        productRepository.save(p5);

                        log.info("Seeded Shops and Products.");
                }

                // Make sure all UI categories have at least one shop for demo purposes
                seedMissingCategory(shopRepository, productRepository, seller, "Dairy", "Amul Milk Parlour", 22.7160, 75.8550, "Fresh Milk 1L", 60.0, "Butter 500g", 250.0);
                seedMissingCategory(shopRepository, productRepository, seller, "Fashion", "Trends Boutique", 22.7230, 75.8600, "Cotton T-Shirt", 499.0, "Denim Jeans", 1299.0);
                seedMissingCategory(shopRepository, productRepository, seller, "Electronics", "Electro World", 22.7250, 75.8520, "Wireless Mouse", 599.0, "Bluetooth Earbuds", 1499.0);
                seedMissingCategory(shopRepository, productRepository, seller, "General", "A to Z Store", 22.7140, 75.8590, "Notebook", 50.0, "Pen Set", 100.0);

                // Backfill unowned legacy shops in existing local databases so demo seller can manage them
                List<Shop> unownedShops = shopRepository.findAll().stream()
                        .filter(s -> s.getOwner() == null)
                        .toList();
                if (!unownedShops.isEmpty()) {
                    for (Shop s : unownedShops) {
                        s.setOwner(seller);
                    }
                    shopRepository.saveAll(unownedShops);
                    log.info("Backfilled owner on {} legacy shop(s) to default seller.", unownedShops.size());
                }

                // Backfill distinct curated images, addresses, descriptions, and rounded MRPs on seeded shops/products
                List<Shop> allShops = shopRepository.findAll();
                boolean shopsUpdated = false;
                for (Shop s : allShops) {
                    String curated = DEMO_SHOP_IMAGES.get(s.getName());
                    if ((s.getImage() == null || s.getImage().isBlank()) && curated != null) {
                        s.setImage(curated);
                        shopsUpdated = true;
                    }
                    String curatedAddr = DEMO_SHOP_ADDRESSES.get(s.getName());
                    if ((s.getAddress() == null || s.getAddress().isBlank()) && curatedAddr != null) {
                        s.setAddress(curatedAddr);
                        shopsUpdated = true;
                    }
                }
                if (shopsUpdated) {
                    shopRepository.saveAll(allShops);
                }

                List<Product> allProducts = productRepository.findAll();
                boolean productsUpdated = false;
                for (Product p : allProducts) {
                    String curatedImg = DEMO_PRODUCT_IMAGES.get(p.getName());
                    if ((p.getImageUrl() == null || p.getImageUrl().isBlank()) && curatedImg != null) {
                        p.setImageUrl(curatedImg);
                        productsUpdated = true;
                    }
                    String curatedDesc = DEMO_PRODUCT_DESCRIPTIONS.get(p.getName());
                    if ((p.getDescription() == null || p.getDescription().isBlank()) && curatedDesc != null) {
                        p.setDescription(curatedDesc);
                        productsUpdated = true;
                    }
                    if ((p.getCategory() == null || p.getCategory().isBlank()) && p.getShop() != null && p.getShop().getCategory() != null) {
                        p.setCategory(p.getShop().getCategory());
                        productsUpdated = true;
                    }
                    if ("Chocolate Cake 500g".equals(p.getName()) || "Denim Jeans".equals(p.getName()) || "Bluetooth Earbuds".equals(p.getName())) {
                        double roundedMrp = Math.round(p.getPrice() * 1.2);
                        if (p.getMrp() == null || Math.abs(p.getMrp() - roundedMrp) > 0.01) {
                            p.setMrp(roundedMrp);
                            productsUpdated = true;
                        }
                    }
                    if ((p.getUnitLabel() == null || p.getUnitLabel().isBlank()) && "Milk 1L".equals(p.getName())) {
                        p.setUnitLabel("1 L Pack");
                        productsUpdated = true;
                    }
                }
                if (productsUpdated) {
                    productRepository.saveAll(allProducts);
                }

                seedDemoBuyerOrdersIfEmpty(buyer, allProducts);
                seedDemoOutboxIfEmpty();

                log.info("User & Shop seeding completed.");
        }

        private void seedDemoBuyerOrdersIfEmpty(User buyer, List<Product> products) {
            if (buyer == null || buyer.getId() == null || products == null || products.isEmpty()) {
                return;
            }
            if (orderRepository.countByCustomer_Id(buyer.getId()) > 0) {
                return;
            }

            Product firstProd = products.getFirst();
            Order deliveredOrder = new Order();
            deliveredOrder.setCustomer(buyer);
            deliveredOrder.setCreatedAt(LocalDateTime.now().minusDays(2));
            deliveredOrder.setStatus(Order.OrderStatus.DELIVERED);
            deliveredOrder.setFulfillmentType(Order.DeliveryMethod.AGENT);
            deliveredOrder.setPaymentMethod("CARD");
            deliveredOrder.setPaymentStatus("PAID");
            deliveredOrder.setContactName(buyer.getName() != null ? buyer.getName() : "Demo Buyer");
            deliveredOrder.setContactPhone("+91-98765-43210");
            deliveredOrder.setDeliveryAddress("42 MG Road, Indore, MP 452001");
            deliveredOrder.setDeliveryLatitude(22.7196);
            deliveredOrder.setDeliveryLongitude(75.8577);
            deliveredOrder.setSubtotalAmount(firstProd.getPrice() * 2);
            deliveredOrder.setTaxAmount(Math.round(firstProd.getPrice() * 2 * 0.05 * 100.0) / 100.0);
            deliveredOrder.setDeliveryCharge(25.0);
            deliveredOrder.setTotalAmount(Math.round((deliveredOrder.getSubtotalAmount() + deliveredOrder.getTaxAmount() + 25.0) * 100.0) / 100.0);

            OrderItem item1 = new OrderItem();
            item1.setOrder(deliveredOrder);
            item1.setProduct(firstProd);
            item1.setShopId(firstProd.getShop() != null ? firstProd.getShop().getId() : null);
            item1.setQuantity(2);
            item1.setPrice(firstProd.getPrice());
            deliveredOrder.setItems(List.of(item1));
            orderRepository.save(deliveredOrder);

            Product secondProd = products.stream()
                    .filter(p -> p.getName() != null && p.getName().toLowerCase().contains("cake"))
                    .findFirst()
                    .orElse(products.size() > 1 ? products.get(1) : firstProd);
            Order activeOrder = new Order();
            activeOrder.setCustomer(buyer);
            activeOrder.setCreatedAt(LocalDateTime.now().minusMinutes(25));
            activeOrder.setDispatchedAt(LocalDateTime.now().minusMinutes(10));
            activeOrder.setStatus(Order.OrderStatus.OUT_FOR_DELIVERY);
            activeOrder.setFulfillmentType(Order.DeliveryMethod.AGENT);
            activeOrder.setPaymentMethod("UPI");
            activeOrder.setPaymentStatus("PAID");
            activeOrder.setAwbNumber("ORION-AWB-DEMO-01");
            activeOrder.setDeliveryPartner("orion_express");
            activeOrder.setDriverName("Orion Express Rider");
            activeOrder.setDriverPhone("+91-90000-00000");
            activeOrder.setDriverLatitude(22.7186);
            activeOrder.setDriverLongitude(75.8568);
            activeOrder.setDeliveryLatitude(22.7196);
            activeOrder.setDeliveryLongitude(75.8577);
            activeOrder.setContactName(buyer.getName() != null ? buyer.getName() : "Demo Buyer");
            activeOrder.setContactPhone("+91-98765-43210");
            activeOrder.setDeliveryAddress("42 MG Road, Indore, MP 452001");
            activeOrder.setSubtotalAmount(secondProd.getPrice());
            activeOrder.setTaxAmount(Math.round(secondProd.getPrice() * 0.05 * 100.0) / 100.0);
            activeOrder.setDeliveryCharge(20.0);
            activeOrder.setTotalAmount(Math.round((activeOrder.getSubtotalAmount() + activeOrder.getTaxAmount() + 20.0) * 100.0) / 100.0);

            OrderItem item2 = new OrderItem();
            item2.setOrder(activeOrder);
            item2.setProduct(secondProd);
            item2.setShopId(secondProd.getShop() != null ? secondProd.getShop().getId() : null);
            item2.setQuantity(1);
            item2.setPrice(secondProd.getPrice());
            activeOrder.setItems(List.of(item2));
            orderRepository.save(activeOrder);

            // Seed a PENDING order on Sharma General Store so Seller Operations starts with an actionable queue
            Product thirdProd = products.stream()
                    .filter(p -> p.getName() != null && p.getName().toLowerCase().contains("bread"))
                    .findFirst()
                    .orElse(firstProd);
            Order pendingOrder = new Order();
            pendingOrder.setCustomer(buyer);
            pendingOrder.setCreatedAt(LocalDateTime.now().minusMinutes(5));
            pendingOrder.setStatus(Order.OrderStatus.PENDING);
            pendingOrder.setFulfillmentType(Order.DeliveryMethod.AGENT);
            pendingOrder.setPaymentMethod("UPI");
            pendingOrder.setPaymentStatus("PAID");
            pendingOrder.setContactName(buyer.getName() != null ? buyer.getName() : "Demo Buyer");
            pendingOrder.setContactPhone("+91-98765-43210");
            pendingOrder.setDeliveryAddress("42 MG Road, Indore, MP 452001");
            pendingOrder.setDeliveryLatitude(22.7196);
            pendingOrder.setDeliveryLongitude(75.8577);
            pendingOrder.setSubtotalAmount(thirdProd.getPrice() * 2);
            pendingOrder.setTaxAmount(Math.round(thirdProd.getPrice() * 2 * 0.05));
            pendingOrder.setDeliveryCharge(15.0);
            pendingOrder.setTotalAmount(pendingOrder.getSubtotalAmount() + pendingOrder.getTaxAmount() + 15.0);

            OrderItem item3 = new OrderItem();
            item3.setOrder(pendingOrder);
            item3.setProduct(thirdProd);
            item3.setShopId(thirdProd.getShop() != null ? thirdProd.getShop().getId() : null);
            item3.setQuantity(2);
            item3.setPrice(thirdProd.getPrice());
            pendingOrder.setItems(List.of(item3));
            orderRepository.save(pendingOrder);

            log.info("Seeded sample buyer orders (DELIVERED + OUT_FOR_DELIVERY + PENDING).");
        }

        private void seedDemoOutboxIfEmpty() {
            if (outboxEventRepository.count() > 0) {
                return;
            }
            OutboxEvent seededPublished = new OutboxEvent();
            seededPublished.setEventId("seed-outbox-order-dispatched-01");
            seededPublished.setAggregateType("ORDER");
            seededPublished.setAggregateId("2");
            seededPublished.setEventType("order.dispatched");
            seededPublished.setPayloadJson("{\"eventType\":\"order.dispatched\",\"aggregateId\":\"2\",\"payload\":{\"awb\":\"ORION-AWB-DEMO-01\",\"driverName\":\"Orion Express Rider\"}}");
            seededPublished.setStatus(OutboxEvent.OutboxStatus.PUBLISHED);
            seededPublished.setRetryCount(0);
            seededPublished.setCreatedAt(java.time.OffsetDateTime.now().minusMinutes(10));
            seededPublished.setPublishedAt(java.time.OffsetDateTime.now().minusMinutes(10));
            outboxEventRepository.save(seededPublished);
        }

        private void seedMissingCategory(
                com.orioncart.backend.repository.ShopRepository shopRepo,
                com.orioncart.backend.repository.ProductRepository prodRepo,
                User owner,
                String category, String shopName, double lat, double lon,
                String p1Name, double p1Price, String p2Name, double p2Price) {

            // Check if any shop with this category exists
            boolean exists = shopRepo.findAll().stream()
                    .anyMatch(s -> category.equalsIgnoreCase(s.getCategory()));
            
            if (!exists) {
                log.info("Seeding missing category: {}", category);
                com.orioncart.backend.model.Shop shop = new com.orioncart.backend.model.Shop();
                shop.setName(shopName);
                shop.setCategory(category);
                shop.setLatitude(lat);
                shop.setLongitude(lon);
                shop.setOwner(owner);
                shopRepo.save(shop);

                com.orioncart.backend.model.Product p1 = new com.orioncart.backend.model.Product();
                p1.setName(p1Name);
                p1.setPrice(p1Price);
                p1.setStockQuantity(50);
                p1.setShop(shop);
                prodRepo.save(p1);

                com.orioncart.backend.model.Product p2 = new com.orioncart.backend.model.Product();
                p2.setName(p2Name);
                p2.setPrice(p2Price);
                p2.setStockQuantity(20);
                p2.setShop(shop);
                prodRepo.save(p2);
            }
        }
}

