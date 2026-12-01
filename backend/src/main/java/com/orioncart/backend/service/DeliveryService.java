package com.orioncart.backend.service;

import com.orioncart.backend.dto.DeliveryServiceabilityResponse;
import com.orioncart.backend.dto.DeliverySlotOption;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.model.Shop;
import com.orioncart.backend.repository.ShopRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class DeliveryService {
    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter SLOT_LABEL_FORMAT = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    @Autowired
    private ShopRepository shopRepository;

    public List<DeliverySlotOption> getPickupSlots(Long shopId, LocalDate date) {
        LocalDate requestedDate = date == null ? LocalDate.now() : date;
        Shop shop = shopId != null ? shopRepository.findById(shopId).orElse(null) : null;

        LocalTime start = parseShopTime(shop != null ? shop.getOpenTime() : null, LocalTime.of(9, 0));
        LocalTime close = parseShopTime(shop != null ? shop.getCloseTime() : null, LocalTime.of(21, 0));
        if (!close.isAfter(start)) {
            close = LocalTime.of(21, 0);
            if (!close.isAfter(start)) {
                start = LocalTime.of(9, 0);
            }
        }

        boolean shopOpen = shop == null || !Boolean.FALSE.equals(shop.getIsOpen());
        boolean isToday = requestedDate.equals(LocalDate.now());
        LocalTime now = LocalTime.now();
        List<DeliverySlotOption> slots = new ArrayList<>();

        for (LocalTime current = start; current.isBefore(close); current = current.plusHours(2)) {
            LocalTime candidateEnd = current.plusHours(2);
            LocalTime end = candidateEnd.isAfter(close) ? close : candidateEnd;
            String label = isToday ? "Today" : requestedDate.toString();
            boolean available = shopOpen && (!isToday || end.isAfter(now));
            slots.add(new DeliverySlotOption(
                    requestedDate + "-pickup-" + current,
                    Order.DeliveryMethod.PICKUP.name(),
                    label,
                    current.format(TIME_FORMAT),
                    end.format(TIME_FORMAT),
                    current.format(SLOT_LABEL_FORMAT) + " - " + end.format(SLOT_LABEL_FORMAT),
                    0,
                    null,
                    available
            ));
            if (end.equals(close)) {
                break;
            }
        }

        return slots;
    }

    private LocalTime parseShopTime(String raw, LocalTime fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            return LocalTime.parse(raw.trim(), TIME_FORMAT);
        } catch (Exception ex) {
            return fallback;
        }
    }

    public List<DeliverySlotOption> getScheduledSlots(LocalDate date) {
        LocalDate requestedDate = date == null ? LocalDate.now() : date;
        boolean isToday = requestedDate.equals(LocalDate.now());
        LocalTime now = LocalTime.now();

        List<SlotTemplate> templates = List.of(
                new SlotTemplate("MORNING", LocalTime.of(9, 0), LocalTime.of(12, 0), LocalTime.of(8, 0), 15),
                new SlotTemplate("AFTERNOON", LocalTime.of(12, 0), LocalTime.of(16, 0), LocalTime.of(12, 0), 15),
                new SlotTemplate("EVENING", LocalTime.of(16, 0), LocalTime.of(20, 0), LocalTime.of(16, 0), 20),
                new SlotTemplate("LATE_EVENING", LocalTime.of(20, 0), LocalTime.of(23, 0), LocalTime.of(20, 0), 25)
        );

        List<DeliverySlotOption> slots = new ArrayList<>();
        for (SlotTemplate template : templates) {
            boolean available = !isToday || template.endTime().isAfter(now);
            slots.add(new DeliverySlotOption(
                    requestedDate + "-scheduled-" + template.id(),
                    Order.DeliveryMethod.SCHEDULED.name(),
                    template.id(),
                    template.startTime().format(TIME_FORMAT),
                    template.endTime().format(TIME_FORMAT),
                    template.startTime().format(SLOT_LABEL_FORMAT) + " - " + template.endTime().format(SLOT_LABEL_FORMAT),
                    template.charge(),
                    null,
                    available
            ));
        }

        return slots;
    }

    public DeliveryServiceabilityResponse checkExpressServiceability(double lat, double lon) {
        try {
            List<Shop> nearbyShops = shopRepository.findNearby(lat, lon, 8.0);
            if (nearbyShops != null && !nearbyShops.isEmpty()) {
                Shop nearestShop = nearbyShops.stream()
                        .min(Comparator.comparingDouble(shop -> distanceFrom(lat, lon, shop)))
                        .orElse(nearbyShops.get(0));

                double distanceKm = distanceFrom(lat, lon, nearestShop);
                return buildExpressResponse(nearestShop, distanceKm, true);
            }
        } catch (Exception ex) {
            // Fall through to fallback below
        }

        try {
            List<Shop> anyShops = shopRepository.findAll();
            if (anyShops != null && !anyShops.isEmpty()) {
                Shop fallbackShop = anyShops.get(0);
                return buildExpressResponse(fallbackShop, 2.5, true);
            }
        } catch (Exception ignored) {}

        return new DeliveryServiceabilityResponse(
                true,
                30,
                "orioncart_express",
                25,
                1L,
                "Partner Shop",
                "Fast store-to-door delivery available"
        );
    }

    public PricingBreakdown calculateOrderPricing(Order order, Set<Shop> orderShops) {
        Order.DeliveryMethod fulfillmentType = order.getFulfillmentType();
        if (fulfillmentType == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Fulfillment type is required");
        }

        if (fulfillmentType == Order.DeliveryMethod.PICKUP) {
            if (orderShops.size() != 1) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pickup is available only for single-shop orders");
            }
            return new PricingBreakdown(0, null, "self_pickup");
        }

        if (order.getDeliveryAddress() == null || order.getDeliveryAddress().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivery address is required");
        }

        if (fulfillmentType == Order.DeliveryMethod.SCHEDULED) {
            if (order.getScheduledSlot() == null || order.getScheduledSlot().isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Scheduled delivery slot is required");
            }
            return new PricingBreakdown(15, null, "orioncart_scheduled");
        }

        if (orderShops.size() != 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Express delivery is available only for single-shop orders");
        }

        if (order.getDeliveryLatitude() == null || order.getDeliveryLongitude() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivery coordinates are required for express delivery");
        }

        Shop shop = orderShops.iterator().next();
        if (shop.getLatitude() == null || shop.getLongitude() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Shop location is unavailable for express delivery");
        }

        double distanceKm = calculateDistanceKm(order.getDeliveryLatitude(), order.getDeliveryLongitude(), shop.getLatitude(), shop.getLongitude());
        DeliveryServiceabilityResponse response = buildExpressResponse(shop, distanceKm, distanceKm <= 8.0);
        if (!response.serviceable()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, response.message());
        }

        return new PricingBreakdown(response.deliveryCharge(), response.estimatedMinutes(), response.partner());
    }

    private DeliveryServiceabilityResponse buildExpressResponse(Shop shop, double distanceKm, boolean serviceable) {
        int estimatedMinutes = estimateExpressMinutes(distanceKm);
        int charge = calculateExpressCharge(distanceKm);

        return new DeliveryServiceabilityResponse(
                serviceable,
                serviceable ? estimatedMinutes : null,
                "shiprocket_hyperlocal",
                serviceable ? charge : null,
                shop.getId(),
                shop.getName(),
                serviceable
                        ? "Express delivery available from " + shop.getName()
                        : "Express delivery is not available for this address."
        );
    }

    private double distanceFrom(double lat, double lon, Shop shop) {
        if (shop.getLatitude() == null || shop.getLongitude() == null) {
            return Double.MAX_VALUE;
        }
        return calculateDistanceKm(lat, lon, shop.getLatitude(), shop.getLongitude());
    }

    private double calculateDistanceKm(double lat1, double lon1, double lat2, double lon2) {
        double earthRadiusKm = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return earthRadiusKm * c;
    }

    private int estimateExpressMinutes(double distanceKm) {
        return (int) Math.round(10 + (distanceKm * 3));
    }

    private int calculateExpressCharge(double distanceKm) {
        if (distanceKm <= 2.0) {
            return 20;
        }
        if (distanceKm <= 5.0) {
            return 35;
        }
        return 50;
    }

    private LocalTime maxTime(LocalTime first, LocalTime second) {
        return first.isAfter(second) ? first : second;
    }

    private record SlotTemplate(String id, LocalTime startTime, LocalTime endTime, LocalTime cutoffTime, int charge) {
    }

    public record PricingBreakdown(Integer deliveryCharge, Integer estimatedMinutes, String partner) {
    }
}

