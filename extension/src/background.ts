import { api, getAuth, type CardOffer } from './api';

// Background worker brokers API calls for the content script so the JWT
// never needs to be exposed to web pages. It only reads the checkout total
// the user explicitly consented to share; no cookies/passwords are touched.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message?.type === 'CARDPOOL_BEST_OFFER') {
        const auth = await getAuth();
        if (!auth) { sendResponse({ ok: false, error: 'NOT_LOGGED_IN' }); return; }
        const { merchant, amountPaise } = message as { merchant: string; amountPaise: number };
        const offers = await api<CardOffer[]>(
          `/api/v1/cards/offers?merchant=${merchant}&amountPaise=${amountPaise}`);
        const eligible = offers.filter((o) => !o.bankMaintenance);
        const best = eligible.sort((a, b) => b.estimatedDiscountPaise - a.estimatedDiscountPaise)[0] ?? null;
        const balance = await api<{ availablePaise: number }>('/api/v1/wallet/balance');
        sendResponse({ ok: true, best, balancePaise: balance.availablePaise, amountPaise });
        return;
      }
      if (message?.type === 'CARDPOOL_PRECHECK') {
        const { cardId, merchant, amountPaise } = message as { cardId: number; merchant: string; amountPaise: number };
        const result = await api('/api/v1/transactions/precheck', {
          method: 'POST',
          body: JSON.stringify({ cardId, merchant, amountPaise, fundingSource: 'WALLET' }),
        });
        sendResponse({ ok: true, result });
        return;
      }
      sendResponse({ ok: false, error: 'UNKNOWN_MESSAGE' });
    } catch (e) {
      sendResponse({ ok: false, error: e instanceof Error ? e.message : 'Request failed' });
    }
  })();
  return true; // async response
});
