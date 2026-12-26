import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  api, inr, loadAuth, saveAuth, ApiError,
  type AuthState, type Bank, type CardOffer, type LedgerEntry, type Metrics, type PreCheck, type Ticket, type Tx,
} from './api';

const inputCls = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand';
const btnCls = 'rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50';
const ghostCls = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-50';
const cardCls = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';

export default function App() {
  const [auth, setAuth] = useState<AuthState | null>(() => loadAuth());
  const updateAuth = useCallback((a: AuthState | null) => { saveAuth(a); setAuth(a); }, []);

  if (!auth) return <AuthScreen onAuth={updateAuth} />;
  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl px-4 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-dark">CardPool</h1>
          <p className="text-xs text-slate-500">Card offers · flat ₹5 commission · sandbox</p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="rounded-full bg-brand-light px-3 py-1 font-medium text-brand-dark">{auth.role}</span>
          <span className="hidden sm:inline text-slate-600">{auth.email}</span>
          <button className={ghostCls} onClick={async () => {
            try { await api('/api/v1/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: auth.refreshToken }) }, auth); } catch { /* ignore */ }
            updateAuth(null);
          }}>Logout</button>
        </div>
      </header>
      {auth.role === 'ADMIN' || auth.role === 'SUPPORT_AGENT'
        ? <AdminDashboard auth={auth} onAuth={updateAuth} />
        : <UserFlow auth={auth} onAuth={updateAuth} />}
    </div>
  );
}

function AuthScreen({ onAuth }: { onAuth: (a: AuthState) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('user@cardpool.local');
  const [password, setPassword] = useState('User@12345');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true); setError('');
    try {
      if (mode === 'register') {
        await api('/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ email, password, fullName }) });
      }
      const a = await api<AuthState>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      onAuth(a);
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong'); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4">
      <h1 className="text-3xl font-extrabold text-brand-dark">CardPool</h1>
      <p className="mt-1 text-sm text-slate-600">Discover bank card offers on Amazon &amp; Flipkart. Flat ₹5 platform commission, only on success.</p>
      <div className={`${cardCls} mt-6 space-y-3`}>
        <div className="flex gap-2">
          <button className={mode === 'login' ? btnCls : ghostCls} onClick={() => setMode('login')}>Login</button>
          <button className={mode === 'register' ? btnCls : ghostCls} onClick={() => setMode('register')}>Register</button>
        </div>
        {mode === 'register' && <input className={inputCls} placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />}
        <input className={inputCls} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className={inputCls} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <button className={`${btnCls} w-full`} disabled={busy} onClick={submit}>{busy ? 'Please wait…' : mode === 'login' ? 'Login' : 'Create account'}</button>
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <strong>Sandbox demo accounts</strong> (dev only): user@cardpool.local / User@12345 ·
          admin@cardpool.local / Admin@123 · support@cardpool.local / Support@123 · Sandbox OTP: 123456
        </div>
      </div>
    </div>
  );
}

function UserFlow({ auth, onAuth }: { auth: AuthState; onAuth: (a: AuthState | null) => void }) {
  const [balance, setBalance] = useState<{ availablePaise: number; heldPaise: number } | null>(null);
  const [offers, setOffers] = useState<CardOffer[]>([]);
  const [merchant, setMerchant] = useState('AMAZON');
  const [amountRupees, setAmountRupees] = useState('1000');
  const [bankFilter, setBankFilter] = useState('');
  const [networkFilter, setNetworkFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selected, setSelected] = useState<CardOffer | null>(null);
  const [funding, setFunding] = useState('WALLET');
  const [precheck, setPrecheck] = useState<PreCheck | null>(null);
  const [tx, setTx] = useState<Tx | null>(null);
  const [otp, setOtp] = useState('');
  const [support, setSupport] = useState<string>('');
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const amountPaise = Math.round((parseFloat(amountRupees) || 0) * 100);
  const shortfall = balance ? Math.max(0, amountPaise + 500 - balance.availablePaise) : 0;

  const refresh = useCallback(async () => {
    try {
      const [b, t, l] = await Promise.all([
        api<{ availablePaise: number; heldPaise: number }>('/api/v1/wallet/balance', {}, auth, onAuth),
        api<Ticket[]>('/api/v1/support/tickets', {}, auth, onAuth),
        api<LedgerEntry[]>('/api/v1/wallet/ledger?size=20', {}, auth, onAuth),
      ]);
      setBalance(b); setTickets(t); setLedger(l);
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load'); }
  }, [auth, onAuth]);

  const loadOffers = useCallback(async () => {
    const params = new URLSearchParams({ merchant, amountPaise: String(amountPaise) });
    if (bankFilter) params.set('bank', bankFilter);
    if (networkFilter) params.set('network', networkFilter);
    if (typeFilter) params.set('cardType', typeFilter);
    try { setOffers(await api<CardOffer[]>(`/api/v1/cards/offers?${params}`, {}, auth, onAuth)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load offers'); }
  }, [auth, onAuth, merchant, amountPaise, bankFilter, networkFilter, typeFilter]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { void loadOffers(); }, [loadOffers]);

  const banks = useMemo(() => [...new Set(offers.map((o) => o.bankName))], [offers]);

  async function runPrecheck(card: CardOffer) {
    setSelected(card); setTx(null); setSupport(''); setError(''); setBusy(true);
    try {
      setPrecheck(await api<PreCheck>('/api/v1/transactions/precheck', {
        method: 'POST',
        body: JSON.stringify({ cardId: card.id, merchant, amountPaise, fundingSource: funding }),
      }, auth, onAuth));
    } catch (e) { setError(e instanceof Error ? e.message : 'Pre-check failed'); }
    finally { setBusy(false); }
  }

  async function topUp(paise: number) {
    setBusy(true); setError('');
    try {
      const t = await api<{ topupId: number }>('/api/v1/wallet/topup/initiate', {
        method: 'POST', body: JSON.stringify({ amountPaise: paise, method: 'UPI' }),
      }, auth, onAuth);
      await api(`/api/v1/wallet/topup/${t.topupId}/sandbox-confirm`, { method: 'POST' }, auth, onAuth);
      await refresh();
      if (selected) await runPrecheck(selected);
    } catch (e) { setError(e instanceof Error ? e.message : 'Top-up failed'); }
    finally { setBusy(false); }
  }

  async function initiate() {
    if (!selected) return;
    setBusy(true); setError('');
    try {
      const created = await api<Tx>('/api/v1/transactions/initiate', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({ cardId: selected.id, merchant, amountPaise, fundingSource: funding }),
      }, auth, onAuth);
      setTx(created);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Initiate failed'); }
    finally { setBusy(false); }
  }

  async function verifyOtp() {
    if (!tx) return;
    setBusy(true); setError('');
    try {
      const result = await api<Tx>('/api/v1/transactions/otp/verify', {
        method: 'POST', body: JSON.stringify({ transactionId: tx.transactionId, otp }),
      }, auth, onAuth);
      setTx(result);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'OTP verification failed');
      const status = await api<Tx>(`/api/v1/transactions/status/${tx.transactionId}`, {}, auth, onAuth).catch(() => null);
      if (status) setTx(status);
      await refresh();
    } finally { setBusy(false); }
  }

  async function autoResolve(action: 'RETRY' | 'REFUND') {
    if (!tx) return;
    setBusy(true);
    try {
      const r = await api<{ classification: string; message: string; suggestedCardId: number | null; ticketId: number | null }>(
        `/api/v1/support/auto-resolve/${tx.transactionId}`,
        { method: 'POST', body: JSON.stringify({ action }) }, auth, onAuth);
      setSupport(`${r.classification} ${r.message}${r.ticketId ? ` (Ticket #${r.ticketId})` : ''}`);
      if (action === 'RETRY' && r.suggestedCardId) {
        const alt = offers.find((o) => o.id === r.suggestedCardId);
        if (alt) await runPrecheck(alt);
      }
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Support resolution failed'); }
    finally { setBusy(false); }
  }

  const failed = tx && ['FAILED', 'TIMEOUT', 'MISMATCHED', 'CANCELLED'].includes(tx.status);

  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <section className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Wallet balance (sandbox ledger)</p>
            <p className="text-2xl font-bold">{balance ? inr(balance.availablePaise) : '…'}</p>
            <p className="text-xs text-slate-500">On hold: {balance ? inr(balance.heldPaise) : '…'}</p>
          </div>
          <button className={ghostCls} disabled={busy} onClick={() => void topUp(100_000)}>Add ₹1,000 via UPI (sandbox)</button>
        </div>
      </section>

      <section className={cardCls}>
        <h2 className="font-bold">Step 1 — Filter &amp; pick a card</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <select className={inputCls} value={merchant} onChange={(e) => setMerchant(e.target.value)}>
            <option value="AMAZON">Amazon India</option>
            <option value="FLIPKART">Flipkart</option>
          </select>
          <input className={inputCls} type="number" min="1" placeholder="Amount (₹)" value={amountRupees}
                 onChange={(e) => setAmountRupees(e.target.value)} />
          <select className={inputCls} value={bankFilter} onChange={(e) => setBankFilter(e.target.value)}>
            <option value="">All banks</option>
            {banks.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <select className={inputCls} value={networkFilter} onChange={(e) => setNetworkFilter(e.target.value)}>
            <option value="">All networks</option><option>VISA</option><option>MASTERCARD</option><option>RUPAY</option><option>AMEX</option>
          </select>
          <select className={inputCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">Credit + Debit</option><option>CREDIT</option><option>DEBIT</option>
          </select>
          <select className={inputCls} value={funding} onChange={(e) => setFunding(e.target.value)}>
            <option value="WALLET">Fund from wallet</option>
            <option value="UPI">Fund via UPI</option>
          </select>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {offers.map((o) => (
            <button key={o.id} onClick={() => void runPrecheck(o)}
                    className={`rounded-xl border p-3 text-left hover:border-brand ${selected?.id === o.id ? 'border-brand bg-brand-light/40' : 'border-slate-200'}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{o.displayName}</p>
                  <p className="text-xs text-slate-500">{o.bankName} · {o.network} {o.cardType} · {o.maskedPan}</p>
                </div>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                  Save {inr(o.estimatedDiscountPaise)}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                {(o.discountBasisPoints / 100).toFixed(o.discountBasisPoints % 100 === 0 ? 0 : 2)}% off up to {inr(o.maxDiscountPaise)}
                {' '}· <span className="font-semibold text-brand-dark">₹5 platform commission</span>
                {o.bankMaintenance && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-700">Bank maintenance</span>}
              </p>
            </button>
          ))}
          {offers.length === 0 && <p className="text-sm text-slate-500">No offers match these filters.</p>}
        </div>
      </section>

      {selected && (
        <section className={cardCls}>
          <h2 className="font-bold">Step 2 — Pre-check &amp; Step 3 — Fund &amp; pay</h2>
          {precheck ? (
            <div className={`mt-2 rounded-lg px-3 py-2 text-sm ${precheck.status === 'ELIGIBLE' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
              <strong>{precheck.status}</strong> ({precheck.code}): {precheck.message}
              <div className="mt-1 text-xs">
                Amount {inr(amountPaise)} + ₹5 commission = {inr(precheck.totalPayablePaise)} payable ·
                estimated discount {inr(precheck.estimatedDiscountPaise)}
                {precheck.suggestedCardId ? ` · Suggested alternative card #${precheck.suggestedCardId}` : ''}
              </div>
            </div>
          ) : <p className="mt-2 text-sm text-slate-500">Running pre-check…</p>}
          {shortfall > 0 && funding === 'WALLET' && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              <span>Wallet is short by {inr(shortfall)} (amount + ₹5).</span>
              <button className={btnCls} disabled={busy} onClick={() => void topUp(shortfall)}>
                Add {inr(shortfall)} via UPI (sandbox)
              </button>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button className={ghostCls} disabled={busy} onClick={() => void runPrecheck(selected)}>Re-run pre-check</button>
            <button className={btnCls} disabled={busy || precheck?.status !== 'ELIGIBLE' || tx?.status === 'OTP_PENDING'}
                    onClick={() => void initiate()}>
              Pay {inr(amountPaise + 500)} (incl. ₹5 fee)
            </button>
          </div>
        </section>
      )}

      {tx && (
        <section className={cardCls}>
          <h2 className="font-bold">Step 4 — OTP &amp; status</h2>
          <p className="mt-1 text-sm">
            Transaction #{tx.transactionId} · <strong>{tx.status}</strong> · {tx.merchant} · {inr(tx.amountPaise)} + ₹5 fee
            {selected ? ` · card token ${selected.tokenId} (${selected.maskedPan})` : ''}
          </p>
          {tx.status === 'OTP_PENDING' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input className={`${inputCls} max-w-[180px]`} placeholder="Bank OTP" value={otp}
                     onChange={(e) => setOtp(e.target.value)} inputMode="numeric" />
              <button className={btnCls} disabled={busy || !otp} onClick={() => void verifyOtp()}>Verify OTP &amp; pay</button>
              <button className={ghostCls} disabled={busy} onClick={async () => {
                const r = await api<Tx>('/api/v1/transactions/cancel', {
                  method: 'POST', body: JSON.stringify({ transactionId: tx.transactionId }),
                }, auth, onAuth).catch((e: Error) => { setError(e.message); return null; });
                if (r) setTx(r); await refresh();
              }}>Cancel (release hold)</button>
              <span className="text-xs text-slate-500">Sandbox OTP: 123456 (wrong OTP ×3 demos failure fallback)</span>
            </div>
          )}
          {tx.status === 'SUCCEEDED' && (
            <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Payment succeeded. Wallet debited {inr(tx.amountPaise + tx.commissionPaise)} (amount + ₹5 commission).
              Estimated card discount: {inr(tx.discountPaise)}.
            </p>
          )}
          {failed && (
            <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <p><strong>Support Agent:</strong> {tx.failureReason ?? 'Payment did not complete.'} Your hold was released in full — zero loss, no commission charged.</p>
              <div className="mt-2 flex gap-2">
                <button className={btnCls} disabled={busy} onClick={() => void autoResolve('RETRY')}>1-click retry (next-best card)</button>
                <button className={ghostCls} disabled={busy} onClick={() => void autoResolve('REFUND')}>Confirm refund</button>
              </div>
              {support && <p className="mt-2 text-red-800">{support}</p>}
            </div>
          )}
        </section>
      )}

      <section className={cardCls}>
        <h2 className="font-bold">Support tickets</h2>
        {tickets.length === 0 ? <p className="mt-1 text-sm text-slate-500">No tickets.</p> : (
          <ul className="mt-2 space-y-2 text-sm">
            {tickets.map((t) => (
              <li key={t.id} className="rounded-lg border border-slate-200 px-3 py-2">
                <strong>#{t.id}</strong> [{t.status}] {t.category} — {t.summary}
                {t.resolution ? <div className="text-xs text-slate-600">{t.resolution}</div> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardCls}>
        <h2 className="font-bold">Wallet ledger (double-entry)</h2>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="text-slate-500"><th className="py-1 pr-2">Reference</th><th className="pr-2">Type</th><th className="pr-2">Direction</th><th className="pr-2">Bucket</th><th>Amount</th></tr></thead>
            <tbody>
              {ledger.map((e) => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="py-1 pr-2 font-mono">{e.reference}</td><td className="pr-2">{e.entryType}</td>
                  <td className="pr-2">{e.direction}</td><td className="pr-2">{e.bucket}</td><td>{inr(e.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function AdminDashboard({ auth, onAuth }: { auth: AuthState; onAuth: (a: AuthState | null) => void }) {
  const isAdmin = auth.role === 'ADMIN';
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [cards, setCards] = useState<CardOffer[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [error, setError] = useState('');
  const [bankForm, setBankForm] = useState({ name: '', code: '' });
  const [cardForm, setCardForm] = useState({
    bankId: '', displayName: '', tokenId: '', maskedPan: '****-****-****-1234',
    network: 'VISA', cardType: 'CREDIT', discountPercent: '10', maxDiscountRupees: '500',
    minRupees: '100', maxRupees: '50000', dailyRupees: '20000', monthlyRupees: '100000', merchants: 'AMAZON,FLIPKART',
  });
  const [topupForm, setTopupForm] = useState({ email: 'user@cardpool.local', rupees: '1000' });
  const [ledgerEmail, setLedgerEmail] = useState('user@cardpool.local');
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

  const refresh = useCallback(async () => {
    try {
      setMetrics(await api<Metrics>('/api/v1/admin/dashboard/metrics', {}, auth, onAuth));
      setTickets(await api<Ticket[]>('/api/v1/support/tickets', {}, auth, onAuth));
      if (isAdmin) {
        setBanks(await api<Bank[]>('/api/v1/admin/banks', {}, auth, onAuth));
        setCards(await api<CardOffer[]>('/api/v1/admin/cards', {}, auth, onAuth));
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load admin data'); }
  }, [auth, onAuth, isAdmin]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function act(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); await refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Action failed'); }
  }

  const stat = (label: string, value: string) => (
    <div className={cardCls}><p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold">{value}</p></div>
  );

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">{isAdmin ? 'Admin dashboard' : 'Support dashboard'}</h2>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {metrics && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stat('Total volume', inr(metrics.totalVolumePaise))}
          {stat('₹5 commissions earned', inr(metrics.totalCommissionPaise))}
          {stat('Success rate', `${metrics.successRatePercent}% (${metrics.succeededCount} ok / ${metrics.failedCount} failed)`)}
          {stat('Active holds', String(metrics.activeHolds))}
          {stat('Stuck / failed tx', String(metrics.stuckOrFailedCount))}
          {stat('Open tickets', String(metrics.openTickets))}
        </div>
      )}

      {isAdmin && (
        <>
          <section className={cardCls}>
            <h3 className="font-bold">Banks</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {banks.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                  <span><strong>{b.name}</strong> ({b.code}) {b.maintenanceMode && <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-700">Maintenance</span>}
                    {!b.active && <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs">Inactive</span>}</span>
                  <span className="flex gap-2">
                    <button className={ghostCls} onClick={() => void act(() => api(`/api/v1/admin/banks/${b.id}`, {
                      method: 'PUT', body: JSON.stringify({ name: b.name, code: b.code, maintenanceMode: !b.maintenanceMode, active: b.active }),
                    }, auth, onAuth))}>{b.maintenanceMode ? 'End maintenance' : 'Maintenance mode'}</button>
                    <button className={ghostCls} onClick={() => void act(() => api(`/api/v1/admin/banks/${b.id}`, {
                      method: 'PUT', body: JSON.stringify({ name: b.name, code: b.code, maintenanceMode: b.maintenanceMode, active: !b.active }),
                    }, auth, onAuth))}>{b.active ? 'Deactivate' : 'Activate'}</button>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <input className={`${inputCls} max-w-[220px]`} placeholder="Bank name" value={bankForm.name}
                     onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })} />
              <input className={`${inputCls} max-w-[140px]`} placeholder="Code" value={bankForm.code}
                     onChange={(e) => setBankForm({ ...bankForm, code: e.target.value })} />
              <button className={btnCls} onClick={() => void act(() => api('/api/v1/admin/banks', {
                method: 'POST', body: JSON.stringify({ name: bankForm.name, code: bankForm.code, maintenanceMode: false, active: true }),
              }, auth, onAuth))}>Add bank</button>
            </div>
          </section>

          <section className={cardCls}>
            <h3 className="font-bold">Card offers (tokenized / masked only)</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {cards.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2">
                  <span><strong>{c.displayName}</strong> · {c.bankName} · {c.network} {c.cardType} · {c.maskedPan}
                    {' '}· {(c.discountBasisPoints / 100)}% up to {inr(c.maxDiscountPaise)} · daily {inr(c.dailyLimitPaise)}
                    {!c.active && <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-xs">Inactive</span>}</span>
                  <button className={ghostCls} onClick={() => void act(() => api(`/api/v1/admin/cards/${c.id}`, {
                    method: 'PUT',
                    body: JSON.stringify({
                      bankId: c.bankId, displayName: c.displayName, tokenId: c.tokenId, maskedPan: c.maskedPan,
                      network: c.network, cardType: c.cardType, discountBasisPoints: c.discountBasisPoints,
                      maxDiscountPaise: c.maxDiscountPaise, minAmountPaise: c.minAmountPaise,
                      maxAmountPaise: c.maxAmountPaise, dailyLimitPaise: c.dailyLimitPaise,
                      monthlyLimitPaise: c.monthlyLimitPaise, merchants: c.merchants, active: !c.active,
                    }),
                  }, auth, onAuth))}>{c.active ? 'Deactivate' : 'Activate'}</button>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <select className={inputCls} value={cardForm.bankId} onChange={(e) => setCardForm({ ...cardForm, bankId: e.target.value })}>
                <option value="">Select bank</option>
                {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <input className={inputCls} placeholder="Display name" value={cardForm.displayName} onChange={(e) => setCardForm({ ...cardForm, displayName: e.target.value })} />
              <input className={inputCls} placeholder="Token ID (tok_…)" value={cardForm.tokenId} onChange={(e) => setCardForm({ ...cardForm, tokenId: e.target.value })} />
              <input className={inputCls} placeholder="****-****-****-1234" value={cardForm.maskedPan} onChange={(e) => setCardForm({ ...cardForm, maskedPan: e.target.value })} />
              <select className={inputCls} value={cardForm.network} onChange={(e) => setCardForm({ ...cardForm, network: e.target.value })}>
                <option>VISA</option><option>MASTERCARD</option><option>RUPAY</option><option>AMEX</option>
              </select>
              <select className={inputCls} value={cardForm.cardType} onChange={(e) => setCardForm({ ...cardForm, cardType: e.target.value })}>
                <option>CREDIT</option><option>DEBIT</option>
              </select>
              <input className={inputCls} placeholder="Discount %" type="number" value={cardForm.discountPercent} onChange={(e) => setCardForm({ ...cardForm, discountPercent: e.target.value })} />
              <input className={inputCls} placeholder="Max discount ₹" type="number" value={cardForm.maxDiscountRupees} onChange={(e) => setCardForm({ ...cardForm, maxDiscountRupees: e.target.value })} />
              <input className={inputCls} placeholder="Merchants (AMAZON,FLIPKART)" value={cardForm.merchants} onChange={(e) => setCardForm({ ...cardForm, merchants: e.target.value })} />
            </div>
            <button className={`${btnCls} mt-3`} onClick={() => void act(() => api('/api/v1/admin/cards', {
              method: 'POST',
              body: JSON.stringify({
                bankId: Number(cardForm.bankId), displayName: cardForm.displayName, tokenId: cardForm.tokenId,
                maskedPan: cardForm.maskedPan, network: cardForm.network, cardType: cardForm.cardType,
                discountBasisPoints: Math.round(parseFloat(cardForm.discountPercent) * 100),
                maxDiscountPaise: Math.round(parseFloat(cardForm.maxDiscountRupees) * 100),
                minAmountPaise: Math.round(parseFloat(cardForm.minRupees) * 100),
                maxAmountPaise: Math.round(parseFloat(cardForm.maxRupees) * 100),
                dailyLimitPaise: Math.round(parseFloat(cardForm.dailyRupees) * 100),
                monthlyLimitPaise: Math.round(parseFloat(cardForm.monthlyRupees) * 100),
                merchants: cardForm.merchants.split(',').map((m) => m.trim().toUpperCase()),
                active: true,
              }),
            }, auth, onAuth))}>Add card offer</button>
          </section>

          <section className={cardCls}>
            <h3 className="font-bold">Wallet top-up &amp; ledger audit</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <input className={`${inputCls} max-w-[260px]`} placeholder="User email" value={topupForm.email}
                     onChange={(e) => setTopupForm({ ...topupForm, email: e.target.value })} />
              <input className={`${inputCls} max-w-[140px]`} placeholder="₹" type="number" value={topupForm.rupees}
                     onChange={(e) => setTopupForm({ ...topupForm, rupees: e.target.value })} />
              <button className={btnCls} onClick={() => void act(() => api('/api/v1/admin/wallet/topup', {
                method: 'POST',
                body: JSON.stringify({ email: topupForm.email, amountPaise: Math.round(parseFloat(topupForm.rupees) * 100), reason: 'Admin dashboard top-up' }),
              }, auth, onAuth))}>Top up wallet</button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <input className={`${inputCls} max-w-[260px]`} placeholder="Ledger for email" value={ledgerEmail}
                     onChange={(e) => setLedgerEmail(e.target.value)} />
              <button className={ghostCls} onClick={() => void act(async () =>
                setLedger(await api<LedgerEntry[]>(`/api/v1/admin/wallet/ledger?email=${encodeURIComponent(ledgerEmail)}`, {}, auth, onAuth)))}>
                Inspect ledger
              </button>
            </div>
            {ledger.length > 0 && (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead><tr className="text-slate-500"><th className="py-1 pr-2">Reference</th><th className="pr-2">Type</th><th className="pr-2">Direction</th><th>Amount</th></tr></thead>
                  <tbody>{ledger.slice(0, 30).map((e) => (
                    <tr key={e.id} className="border-t border-slate-100">
                      <td className="py-1 pr-2 font-mono">{e.reference}</td><td className="pr-2">{e.entryType}</td>
                      <td className="pr-2">{e.direction}/{e.bucket}</td><td>{inr(e.amountPaise)}</td>
                    </tr>))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <section className={cardCls}>
        <h3 className="font-bold">Support ticket queue</h3>
        {tickets.length === 0 ? <p className="mt-1 text-sm text-slate-500">No tickets.</p> : (
          <ul className="mt-2 space-y-2 text-sm">
            {tickets.map((t) => (
              <li key={t.id} className="rounded-lg border border-slate-200 px-3 py-2">
                <strong>#{t.id}</strong> [{t.status}] user {t.userId} · tx {t.transactionId ?? '—'} · {t.category} — {t.summary}
              </li>
            ))}
          </ul>
        )}
      </section>
      <button className={ghostCls} onClick={() => void refresh()}>Refresh dashboard</button>
    </div>
  );
}
