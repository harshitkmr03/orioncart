package com.orioncart.backend.repository;

import com.orioncart.backend.model.CustomerAddress;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CustomerAddressRepository extends JpaRepository<CustomerAddress, Long> {
    List<CustomerAddress> findByUser_IdOrderByIsDefaultDescCreatedAtDesc(Long userId);
}
