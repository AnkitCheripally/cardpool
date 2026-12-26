package com.cardpool;

import com.cardpool.domain.*;
import com.cardpool.repository.*;
import com.cardpool.service.CardPreCheckService;
import com.cardpool.service.LedgerService;
import com.cardpool.service.SupportServices;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class UnitTest {

    @Test
    void fieldEncryption_aesGcmRoundTrip() {
        var svc = new SupportServices.FieldEncryptionService("");
        String cipher = svc.encrypt("sensitive-metadata");
        assertNotEquals("sensitive-metadata", cipher);
        assertEquals("sensitive-metadata", svc.decrypt(cipher));
    }

    @Test
    void estimatedDiscount_cappedAtMax() {
        CardOfferInstrument card = new CardOfferInstrument();
        card.setDiscountBasisPoints(1000); // 10%
        card.setMaxDiscountPaise(50_000);  // cap ₹500
        assertEquals(10_000, CardPreCheckService.estimatedDiscount(card, 100_000)); // ₹100 off ₹1,000
        assertEquals(50_000, CardPreCheckService.estimatedDiscount(card, 10_000_000)); // capped
    }

    @Test
    void precheck_bankMaintenanceRejected_mockito() {
        CardOfferInstrumentRepository cards = mock(CardOfferInstrumentRepository.class);
        BankAccountRepository banks = mock(BankAccountRepository.class);
        TransactionIntentRepository txs = mock(TransactionIntentRepository.class);
        LedgerService ledger = mock(LedgerService.class);

        CardOfferInstrument card = new CardOfferInstrument();
        card.setBankId(7L); card.setActive(true); card.setMerchants("AMAZON");
        card.setMinAmountPaise(0); card.setMaxAmountPaise(0);
        BankAccount bank = new BankAccount();
        bank.setActive(true); bank.setMaintenanceMode(true);
        when(banks.findById(7L)).thenReturn(Optional.of(bank));

        var svc = new CardPreCheckService(cards, banks, txs, ledger, 500);
        assertEquals("BANK_MAINTENANCE",
                svc.rejectionCode(1L, card, Merchant.AMAZON, 100_000, FundingSource.WALLET, false));
        verify(banks).findById(7L);
    }
}
