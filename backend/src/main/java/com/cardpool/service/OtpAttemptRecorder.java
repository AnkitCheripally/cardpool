package com.cardpool.service;

import com.cardpool.domain.OtpChallenge;
import com.cardpool.domain.OtpStatus;
import com.cardpool.repository.OtpChallengeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Records OTP attempts in their own transaction so a rejected attempt is never rolled back. */
@Service
public class OtpAttemptRecorder {
    private final OtpChallengeRepository otps;
    public OtpAttemptRecorder(OtpChallengeRepository otps) { this.otps = otps; }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int recordFailedAttempt(Long challengeId) {
        OtpChallenge ch = otps.findById(challengeId).orElseThrow();
        ch.setAttempts(ch.getAttempts() + 1);
        otps.save(ch);
        return ch.getAttempts();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markFailed(Long challengeId) {
        otps.findById(challengeId).ifPresent(ch -> { ch.setStatus(OtpStatus.FAILED); otps.save(ch); });
    }
}
