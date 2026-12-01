package com.orioncart.backend.controller;

import com.orioncart.backend.model.CustomerAddress;
import com.orioncart.backend.service.AddressService;
import com.orioncart.backend.service.AuthService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/addresses")
@CrossOrigin(origins = "*")
public class AddressController {

    @Autowired
    private AddressService addressService;

    @Autowired
    private AuthService authService;

    @GetMapping
    public List<CustomerAddress> listMyAddresses(@RequestHeader(value = "X-Auth-Token", required = false) String token) {
        Long userId = requireUser(token);
        return addressService.getAddressesForUser(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CustomerAddress createAddress(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @RequestBody CustomerAddress payload) {
        Long userId = requireUser(token);
        return addressService.createAddress(userId, payload);
    }

    @PutMapping("/{id}")
    public CustomerAddress updateAddress(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id,
            @RequestBody CustomerAddress payload) {
        Long userId = requireUser(token);
        return addressService.updateAddress(userId, id, payload);
    }

    @PutMapping("/{id}/default")
    public CustomerAddress setDefaultAddress(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        Long userId = requireUser(token);
        return addressService.setDefaultAddress(userId, id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAddress(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        Long userId = requireUser(token);
        addressService.deleteAddress(userId, id);
    }

    private Long requireUser(String token) {
        return authService.getUserIdForToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required"));
    }
}
