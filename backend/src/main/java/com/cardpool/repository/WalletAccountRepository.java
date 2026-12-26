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

public interface WalletAccountRepository extends JpaRepository<WalletAccount, Long> {
    Optional<WalletAccount> findByOwnerIdAndType(Long ownerId, WalletType type);
    Optional<WalletAccount> findFirstByType(WalletType type);
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select w from WalletAccount w where w.id=:id") Optional<WalletAccount> findByIdForUpdate(@Param("id") Long id);
}
