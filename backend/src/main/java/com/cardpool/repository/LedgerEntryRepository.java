package com.cardpool.repository;

import com.cardpool.domain.*;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Long> {
    Page<LedgerEntry> findByWalletIdOrderByIdDesc(Long walletId, Pageable pageable);
    List<LedgerEntry> findByReference(String reference);
    List<LedgerEntry> findByWalletIdOrderByIdDesc(Long walletId);
}
