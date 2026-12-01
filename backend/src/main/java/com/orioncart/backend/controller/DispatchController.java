package com.orioncart.backend.controller;

import com.orioncart.backend.dto.OrderDTO;
import com.orioncart.backend.mapper.OrderMapper;
import com.orioncart.backend.service.AuthService;
import com.orioncart.backend.service.DispatchService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/driver")
@CrossOrigin(origins = "*")
public class DispatchController {

    @Autowired private DispatchService dispatchService;
    @Autowired private OrderMapper orderMapper;
    @Autowired private AuthService authService;

    @GetMapping("/orders")
    public List<OrderDTO> listDriverOrders(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        Long driverId = requireUser(token);
        return dispatchService.getDriverQueue(driverId).stream()
                .map(orderMapper::toDTO)
                .toList();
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
