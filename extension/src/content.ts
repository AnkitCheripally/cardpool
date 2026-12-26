// Content script: Amazon.in / Flipkart checkout detection.
// The checkout total is read ONLY after the user clicks the CardPool button
// (explicit consent). No passwords, cookies, or page data are transmitted —
// only the merchant + total go to the CardPool backend via the background worker.

const merchant = location.hostname.includes('flipkart') ? 'FLIPKART' : 'AMAZON';

function readCheckoutTotalPaise(): number | null {
  const selectors = [
    '#subtotals-marketplace-table .grand-total-price',
    '.grand-total-price',
    '#orderSummaryPrimaryActionBtn',
    '[class*="grandTotal"]',
    '[class*="totalAmount"]',
  ];
  const candidates: string[] = [];
  for (const sel of selectors) {
    document.querySelectorAll(sel).forEach((el) => candidates.push(el.textContent ?? ''));
  }
  const bodyText = document.body?.innerText ?? '';
  const totalMatch = bodyText.match(/(?:order total|total amount|grand total|amount payable)[^\d₹]{0,40}₹\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (totalMatch) candidates.push(totalMatch[1]);
  for (const text of candidates) {
    const m = text.replace(/,/g, '').match(/([\d]+(?:\.\d{1,2})?)/);
    if (m) {
      const rupees = parseFloat(m[1]);
      if (rupees > 0) return Math.round(rupees * 100);
    }
  }
  return null;
}

function el(tag: string, text: string, style: string): HTMLElement {
  const node = document.createElement(tag);
  node.textContent = text;
  node.setAttribute('style', style);
  return node;
}

const host = document.createElement('div');
host.id = 'cardpool-badge-host';
document.body.appendChild(host);
const shadow = host.attachShadow({ mode: 'open' });

const wrap = el('div', '', 'position:fixed;right:16px;bottom:16px;z-index:2147483647;font-family:system-ui,sans-serif;');
const button = el('button', 'Check CardPool savings',
  'background:#6d28d9;color:#fff;border:0;border-radius:999px;padding:10px 16px;font-weight:600;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.25)');
const panel = el('div', '',
  'display:none;margin-top:8px;max-width:320px;background:#fff;color:#111;border:1px solid #ddd;border-radius:12px;padding:12px;box-shadow:0 8px 24px rgba(0,0,0,.2);font-size:14px');
wrap.append(button, panel);
shadow.appendChild(wrap);

const inr = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

button.addEventListener('click', async () => {
  panel.style.display = 'block';
  panel.textContent = 'Checking eligible card offers…';
  const amountPaise = readCheckoutTotalPaise();
  if (!amountPaise) {
    panel.textContent = 'Could not read a checkout total on this page. Open the CardPool app to enter the amount manually.';
    return;
  }
  try {
    const res = await chrome.runtime.sendMessage({ type: 'CARDPOOL_BEST_OFFER', merchant, amountPaise });
    if (!res?.ok) {
      panel.textContent = res?.error === 'NOT_LOGGED_IN'
        ? 'Login via the CardPool extension popup first, then check savings again.'
        : `CardPool check failed: ${res?.error ?? 'unknown error'}. Support: open the CardPool app.`;
      return;
    }
    if (!res.best) {
      panel.textContent = `No eligible CardPool offer for ${inr(amountPaise)} on ${merchant} right now.`;
      return;
    }
    const best = res.best;
    panel.innerHTML = '';
    panel.append(
      el('div', `Save ${inr(best.estimatedDiscountPaise)} with CardPool (₹5 fee)`, 'font-weight:700;color:#4c1d95'),
      el('div', `${best.displayName} · ${best.bankName} · ${best.maskedPan}`, 'margin-top:4px'),
      el('div', `Checkout total ${inr(amountPaise)} · wallet balance ${inr(res.balancePaise)}`, 'margin-top:4px;color:#555'),
    );
    const precheckBtn = el('button', 'Run pre-check',
      'margin-top:8px;background:#6d28d9;color:#fff;border:0;border-radius:8px;padding:8px 12px;font-weight:600;cursor:pointer') as HTMLButtonElement;
    const status = el('div', '', 'margin-top:8px');
    precheckBtn.addEventListener('click', async () => {
      status.textContent = 'Running pre-check…';
      const r = await chrome.runtime.sendMessage({
        type: 'CARDPOOL_PRECHECK', cardId: best.id, merchant, amountPaise,
      });
      status.textContent = r?.ok
        ? `${r.result.status}: ${r.result.message} Complete payment in the CardPool app/extension popup.`
        : `Pre-check failed: ${r?.error ?? 'unknown'}. Support Agent is available in the CardPool app.`;
    });
    panel.append(precheckBtn, status);
  } catch (e) {
    panel.textContent = `CardPool check failed: ${e instanceof Error ? e.message : 'unknown error'}`;
  }
});
