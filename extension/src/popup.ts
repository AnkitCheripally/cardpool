import { api, getAuth, setAuth, inr, APP_URL, type AuthState, type CardOffer } from './api';

const root = document.getElementById('root')!;

function h(html: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

async function render() {
  const auth = await getAuth();
  root.innerHTML = '';
  if (!auth) return renderLogin();
  return renderMain(auth);
}

function renderLogin() {
  const view = h(`
    <input id="email" placeholder="Email" value="user@cardpool.local" />
    <input id="password" type="password" placeholder="Password" value="User@12345" />
    <button id="login">Login</button>
    <div class="hint">Sandbox demo: user@cardpool.local / User@12345 (dev only). Password is never stored; JWT goes to chrome.storage.session.</div>
    <div class="msg err" id="msg"></div>`);
  root.appendChild(view);
  view.querySelector('#login')!.addEventListener('click', async () => {
    const email = (view.querySelector('#email') as HTMLInputElement).value;
    const password = (view.querySelector('#password') as HTMLInputElement).value;
    const msg = view.querySelector('#msg')!;
    try {
      const auth = await api<AuthState>('/api/v1/auth/login', {
        method: 'POST', body: JSON.stringify({ email, password }),
      });
      await setAuth(auth);
      await render();
    } catch (e) { msg.textContent = e instanceof Error ? e.message : 'Login failed'; }
  });
}

async function renderMain(auth: AuthState) {
  const view = h(`
    <div class="msg">Logged in as <strong>${esc(auth.email)}</strong> (${esc(auth.role)})</div>
    <div class="msg" id="balance">Wallet: …</div>
    <select id="merchant"><option value="AMAZON">Amazon India</option><option value="FLIPKART">Flipkart</option></select>
    <input id="amount" type="number" value="1000" min="1" placeholder="Amount (₹)" />
    <button id="offers">Show eligible offers</button>
    <div id="list"></div>
    <div class="msg" id="msg"></div>
    <button class="ghost" id="logout">Logout</button>`);
  root.appendChild(view);
  const msg = view.querySelector('#msg') as HTMLElement;
  const list = view.querySelector('#list') as HTMLElement;

  try {
    const b = await api<{ availablePaise: number; heldPaise: number }>('/api/v1/wallet/balance');
    view.querySelector('#balance')!.textContent =
      `Wallet: ${inr(b.availablePaise)} available · ${inr(b.heldPaise)} on hold`;
  } catch (e) { msg.textContent = e instanceof Error ? e.message : 'Failed to load balance'; msg.className = 'msg err'; }

  view.querySelector('#logout')!.addEventListener('click', async () => {
    try {
      await api('/api/v1/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: auth.refreshToken }) });
    } catch { /* ignore */ }
    await setAuth(null);
    await render();
  });

  view.querySelector('#offers')!.addEventListener('click', async () => {
    const merchant = (view.querySelector('#merchant') as HTMLSelectElement).value;
    const amountPaise = Math.round(parseFloat((view.querySelector('#amount') as HTMLInputElement).value || '0') * 100);
    list.innerHTML = ''; msg.textContent = '';
    try {
      const offers = await api<CardOffer[]>(`/api/v1/cards/offers?merchant=${merchant}&amountPaise=${amountPaise}`);
      if (offers.length === 0) { list.textContent = 'No offers for these filters.'; return; }
      for (const offer of offers) {
        const item = h(`<div class="offer">
          <strong>${esc(offer.displayName)}</strong><br/>
          ${esc(offer.bankName)} · ${esc(offer.network)} ${esc(offer.cardType)} · ${esc(offer.maskedPan)}<br/>
          Save ${inr(offer.estimatedDiscountPaise)} · ₹5 fee${offer.bankMaintenance ? ' · <span class="err">Bank maintenance</span>' : ''}
          <br/><button>Pre-check &amp; pay</button></div>`);
        item.querySelector('button')!.addEventListener('click', () => void checkout(offer, merchant, amountPaise, msg));
        list.appendChild(item);
      }
    } catch (e) { msg.textContent = e instanceof Error ? e.message : 'Failed to load offers'; msg.className = 'msg err'; }
  });
}

async function checkout(offer: CardOffer, merchant: string, amountPaise: number, msg: HTMLElement) {
  msg.className = 'msg';
  try {
    const pc = await api<{ status: string; message: string }>('/api/v1/transactions/precheck', {
      method: 'POST',
      body: JSON.stringify({ cardId: offer.id, merchant, amountPaise, fundingSource: 'WALLET' }),
    });
    if (pc.status !== 'ELIGIBLE') { msg.textContent = `Pre-check ${pc.status}: ${pc.message}`; msg.className = 'msg err'; return; }
    const tx = await api<{ transactionId: number; status: string }>('/api/v1/transactions/initiate', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ cardId: offer.id, merchant, amountPaise, fundingSource: 'WALLET' }),
    });
    const otp = prompt(`Funds held (amount + ₹5). Enter bank OTP (sandbox: 123456) for transaction #${tx.transactionId}:`);
    if (!otp) { msg.textContent = 'OTP entry cancelled. Cancel the transaction in the app to release the hold.'; return; }
    const result = await api<{ status: string; failureReason: string | null }>('/api/v1/transactions/otp/verify', {
      method: 'POST', body: JSON.stringify({ transactionId: tx.transactionId, otp }),
    });
    if (result.status === 'SUCCEEDED') {
      msg.textContent = `Payment succeeded. Debited ${inr(amountPaise + 500)} (incl. ₹5 commission).`;
      msg.className = 'msg ok';
    } else {
      msg.innerHTML = `Payment ${esc(result.status)}: ${esc(result.failureReason ?? '')} Hold released in full. ` +
        `<a href="${APP_URL}" target="_blank">Open Support Agent in CardPool app</a>`;
      msg.className = 'msg err';
    }
  } catch (e) {
    msg.innerHTML = `${esc(e instanceof Error ? e.message : 'Checkout failed')} ` +
      `<a href="${APP_URL}" target="_blank">Open Support Agent</a>`;
    msg.className = 'msg err';
  }
}

void render();
