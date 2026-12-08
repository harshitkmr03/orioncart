package com.orioncart.backend.controller;

import com.orioncart.backend.dto.OrderDTO;
import com.orioncart.backend.mapper.OrderMapper;
import com.orioncart.backend.model.Order;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.DispatchService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/driver")
public class DispatchController {

    @Autowired private DispatchService dispatchService;
    @Autowired private OrderMapper orderMapper;
    @Autowired private AuthService authService;

    @GetMapping("/orders")
    public ResponseEntity<List<OrderDTO>> listDriverOrders(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        Long driverId = requireUser(token);
        List<Order> all = dispatchService.getDriverQueue(driverId);
        if (page != null) {
            int p = Math.max(0, page);
            int s = Math.min(100, Math.max(1, size == null ? 20 : size));
            int from = Math.min(p * s, all.size());
            int to = Math.min(from + s, all.size());
            int totalPages = (int) Math.ceil((double) all.size() / s);
            return ResponseEntity.ok()
                    .header("X-Total-Count", String.valueOf(all.size()))
                    .header("X-Total-Pages", String.valueOf(totalPages))
                    .body(all.subList(from, to).stream().map(orderMapper::toDTO).toList());
        }
        return ResponseEntity.ok(all.stream().map(orderMapper::toDTO).toList());
    }

    @PostMapping("/orders/{id}/claim")
    public OrderDTO claimOrder(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        Long driverId = requireUser(token);
        return orderMapper.toDTO(dispatchService.claimOrder(id, driverId));
    }

    @PutMapping("/orders/{id}/location")
    public OrderDTO updateLocation(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, Object> body) {
        Long driverId = requireUser(token);
        Double lat = body != null && body.get("lat") != null ? ((Number) body.get("lat")).doubleValue() : null;
        Double lon = body != null && body.get("lon") != null ? ((Number) body.get("lon")).doubleValue() : null;
        boolean step = body != null && Boolean.TRUE.equals(body.get("stepTowardDestination"));
        return orderMapper.toDTO(dispatchService.updateDriverLocation(id, driverId, lat, lon, step));
    }

    @PostMapping("/orders/{id}/deliver")
    public OrderDTO markDelivered(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        Long driverId = requireUser(token);
        return orderMapper.toDTO(dispatchService.markDelivered(id, driverId));
    }

    private Long requireUser(String token) {
        return authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
    }
}
