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

public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {
    List<SupportTicket> findByUserIdOrderByIdDesc(Long userId);
    List<SupportTicket> findAllByOrderByIdDesc();
    Optional<SupportTicket> findFirstByTransactionIdOrderByIdDesc(Long transactionId);
    long countByStatus(TicketStatus status);
}
