package com.orioncart.backend.service;

import com.orioncart.backend.model.CustomerAddress;
import com.orioncart.backend.model.User;
import com.orioncart.backend.repository.CustomerAddressRepository;
import com.orioncart.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@Transactional
public class AddressService {

    @Autowired
    private CustomerAddressRepository addressRepository;

    @Autowired
    private UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<CustomerAddress> getAddressesForUser(Long userId) {
        return addressRepository.findByUser_IdOrderByIsDefaultDescCreatedAtDesc(userId);
    }

    public CustomerAddress createAddress(Long userId, CustomerAddress payload) {
        if (payload == null || payload.getAddressLine() == null || payload.getAddressLine().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Address line is required");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));

        List<CustomerAddress> existing = addressRepository.findByUser_IdOrderByIsDefaultDescCreatedAtDesc(userId);
        boolean makeDefault = Boolean.TRUE.equals(payload.getIsDefault()) || existing.isEmpty();
        if (makeDefault) {
            clearDefaults(existing);
        }

        CustomerAddress addr = new CustomerAddress();
        addr.setUser(user);
        addr.setLabel(payload.getLabel() == null || payload.getLabel().isBlank() ? "Home" : payload.getLabel().trim());
        addr.setFullName(payload.getFullName());
        addr.setPhone(payload.getPhone());
        addr.setAddressLine(payload.getAddressLine().trim());
        addr.setCity(payload.getCity());
        addr.setState(payload.getState());
        addr.setZipCode(payload.getZipCode());
        addr.setLatitude(payload.getLatitude());
        addr.setLongitude(payload.getLongitude());
        addr.setIsDefault(makeDefault);

        return addressRepository.save(addr);
    }

    public CustomerAddress updateAddress(Long userId, Long addressId, CustomerAddress payload) {
        CustomerAddress addr = verifyOwnership(userId, addressId);
        if (payload.getLabel() != null && !payload.getLabel().isBlank()) {
            addr.setLabel(payload.getLabel().trim());
        }
        if (payload.getFullName() != null) addr.setFullName(payload.getFullName());
        if (payload.getPhone() != null) addr.setPhone(payload.getPhone());
        if (payload.getAddressLine() != null && !payload.getAddressLine().isBlank()) {
            addr.setAddressLine(payload.getAddressLine().trim());
        }
        if (payload.getCity() != null) addr.setCity(payload.getCity());
        if (payload.getState() != null) addr.setState(payload.getState());
        if (payload.getZipCode() != null) addr.setZipCode(payload.getZipCode());
        if (payload.getLatitude() != null) addr.setLatitude(payload.getLatitude());
        if (payload.getLongitude() != null) addr.setLongitude(payload.getLongitude());
        if (Boolean.TRUE.equals(payload.getIsDefault())) {
            clearDefaults(addressRepository.findByUser_IdOrderByIsDefaultDescCreatedAtDesc(userId));
            addr.setIsDefault(Boolean.TRUE);
        }
        return addressRepository.save(addr);
    }

    public CustomerAddress setDefaultAddress(Long userId, Long addressId) {
        CustomerAddress addr = verifyOwnership(userId, addressId);
        clearDefaults(addressRepository.findByUser_IdOrderByIsDefaultDescCreatedAtDesc(userId));
        addr.setIsDefault(Boolean.TRUE);
        return addressRepository.save(addr);
    }

    public void deleteAddress(Long userId, Long addressId) {
        CustomerAddress addr = verifyOwnership(userId, addressId);
        boolean wasDefault = Boolean.TRUE.equals(addr.getIsDefault());
        addressRepository.delete(addr);
        if (wasDefault) {
            List<CustomerAddress> remaining = addressRepository.findByUser_IdOrderByIsDefaultDescCreatedAtDesc(userId);
            if (!remaining.isEmpty()) {
                remaining.get(0).setIsDefault(Boolean.TRUE);
                addressRepository.save(remaining.get(0));
            }
        }
    }

    private CustomerAddress verifyOwnership(Long userId, Long addressId) {
        CustomerAddress addr = addressRepository.findById(addressId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Address not found"));
        if (addr.getUser() == null || !userId.equals(addr.getUser().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not own this address");
        }
        return addr;
    }

    private void clearDefaults(List<CustomerAddress> addresses) {
        for (CustomerAddress existing : addresses) {
            if (Boolean.TRUE.equals(existing.getIsDefault())) {
                existing.setIsDefault(Boolean.FALSE);
            }
        }
        addressRepository.saveAll(addresses);
    }
}
