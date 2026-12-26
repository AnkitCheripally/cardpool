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

public interface TransactionIntentRepository extends JpaRepository<TransactionIntent, Long> {
    Optional<TransactionIntent> findByUserIdAndIdempotencyKey(Long userId, String idempotencyKey);
    List<TransactionIntent> findByUserIdOrderByIdDesc(Long userId);
    long countByStatus(TxStatus status);
    long countByUserIdAndCreatedAtAfter(Long userId, Instant after);
    @Query("select coalesce(sum(t.amountPaise),0) from TransactionIntent t where t.cardId=:cardId and t.status in :statuses and t.createdAt>=:from") long sumAmountForCardSince(@Param("cardId") Long cardId, @Param("statuses") Collection<TxStatus> statuses, @Param("from") Instant from);
    @Query("select coalesce(sum(t.amountPaise),0) from TransactionIntent t where t.status=:status") long sumAmountByStatus(@Param("status") TxStatus status);
    List<TransactionIntent> findByStatusInOrderByIdDesc(Collection<TxStatus> statuses);
}
