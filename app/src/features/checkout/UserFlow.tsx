import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ApiError } from '../../api/client';
import { offersApi, supportApi, transactionsApi, walletApi } from '../../api/endpoints';
import { COMMISSION_PAISE } from '../../lib/constants';
import { formatInr, parseRupeesToPaise } from '../../lib/money';
import { validateAmount } from '../../lib/validation';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import type { CardOffer, LedgerEntry, PreCheck, Ticket, Tx } from '../../types/domain';
import { ErrorBanner } from '../../components/ui/Feedback';
import { Pill, statusTone } from '../../components/ui/Pill';
import {
  btnCls,
  fadeUp,
  ghostCls,
  labelCls,
  mintBtnCls,
  panelCls,
  selectCls,
} from '../../components/ui/styles';
import { AmountInput } from '../../components/domain/AmountInput';
import { Breakdown } from '../../components/domain/Breakdown';
import { LedgerTable } from '../../components/domain/LedgerTable';
import { OtpInput } from '../../components/domain/OtpInput';
import { PreCheckChecklist } from '../../components/domain/PreCheckChecklist';
import { Stepper } from '../../components/domain/Stepper';
import { TicketTable } from '../../components/domain/TicketTable';
import { VisualBankCard } from '../../components/domain/VisualBankCard';
import { SupportDrawer } from './SupportDrawer';
import { TopUpModal } from './TopUpModal';
import { WalletHero } from './WalletHero';

export function UserFlow() {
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
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupRupees, setTopupRupees] = useState('1000');
  const [supportOpen, setSupportOpen] = useState(false);

  const amountPaise = parseRupeesToPaise(amountRupees) ?? 0;
  const debouncedPaise = useDebouncedValue(amountPaise, 350);

  const shortfall = balance ? Math.max(0, amountPaise + COMMISSION_PAISE - balance.availablePaise) : 0;
  const bestSaving = offers.reduce((m, o) => Math.max(m, o.estimatedDiscountPaise), 0);
  const estDiscount =
    precheck && selected
      ? precheck.estimatedDiscountPaise
      : selected
        ? selected.estimatedDiscountPaise
        : bestSaving;
  const failed = tx && ['FAILED', 'TIMEOUT', 'MISMATCHED', 'CANCELLED'].includes(tx.status);
  const step = tx ? 4 : selected ? (precheck?.status === 'ELIGIBLE' ? 3 : 2) : 1;

  const amountError = useMemo(
    () =>
      amountRupees === ''
        ? 'Enter an order amount greater than ₹0.'
        : (validateAmount(amountPaise, selected) ?? ''),
    [amountRupees, amountPaise, selected],
  );

  const refresh = useCallback(async () => {
    try {
      const [b, t, l] = await Promise.all([walletApi.balance(), supportApi.tickets(), walletApi.ledger(20)]);
      setBalance(b);
      setTickets(t);
      setLedger(l);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }, []);

  const offersAbort = useRef<AbortController | null>(null);
  const loadOffers = useCallback(async () => {
    offersAbort.current?.abort();
    const controller = new AbortController();
    offersAbort.current = controller;
    try {
      const list = await offersApi.list(
        {
          merchant,
          amountPaise: debouncedPaise,
          bank: bankFilter,
          network: networkFilter,
          cardType: typeFilter,
        },
        controller.signal,
      );
      setOffers(list);
      setSelected((prev) => (prev ? (list.find((o) => o.id === prev.id) ?? prev) : prev));
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'ABORTED')) {
        setError(e instanceof Error ? e.message : 'Failed to load offers');
      }
    }
  }, [merchant, debouncedPaise, bankFilter, networkFilter, typeFilter]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  const banks = useMemo(() => [...new Set(offers.map((o) => o.bankName))], [offers]);

  const precheckSeq = useRef(0);
  const runPrecheck = useCallback(async (card: CardOffer, amt: number, fund: string, merch: string) => {
    const seq = ++precheckSeq.current;
    setBusy(true);
    try {
      const result = await transactionsApi.precheck({
        cardId: card.id,
        merchant: merch,
        amountPaise: amt,
        fundingSource: fund,
      });
      if (seq === precheckSeq.current) setPrecheck(result);
    } catch (e) {
      if (seq === precheckSeq.current) setError(e instanceof Error ? e.message : 'Pre-check failed');
    } finally {
      if (seq === precheckSeq.current) setBusy(false);
    }
  }, []);

  function pickCard(card: CardOffer) {
    setSelected(card);
    setTx(null);
    setSupport('');
    setError('');
    setOtp('');
    void runPrecheck(card, amountPaise, funding, merchant);
  }

  // Re-run pre-check (debounced) when amount / funding / merchant changes after a card is picked.
  useEffect(() => {
    if (!selected || tx) return;
    const t = setTimeout(() => {
      void runPrecheck(selected, debouncedPaise, funding, merchant);
    }, 450);
    return () => clearTimeout(t);
  }, [debouncedPaise, funding, merchant, selected, tx, runPrecheck]);

  async function topUp(paise: number) {
    setBusy(true);
    setError('');
    try {
      const t = await walletApi.initiateTopup(paise);
      await walletApi.sandboxConfirmTopup(t.topupId);
      setTopupOpen(false);
      await refresh();
      if (selected) await runPrecheck(selected, amountPaise, funding, merchant);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Top-up failed');
    } finally {
      setBusy(false);
    }
  }

  async function initiate() {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const created = await transactionsApi.initiate(
        { cardId: selected.id, merchant, amountPaise, fundingSource: funding },
        crypto.randomUUID(),
      );
      setTx(created);
      setOtp('');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Initiate failed');
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    if (!tx) return;
    setBusy(true);
    setError('');
    try {
      const result = await transactionsApi.verifyOtp(tx.transactionId, otp);
      setTx(result);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'OTP verification failed');
      const status = await transactionsApi.status(tx.transactionId).catch(() => null);
      if (status) setTx(status);
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function autoResolve(action: 'RETRY' | 'REFUND') {
    if (!tx) return;
    setBusy(true);
    try {
      const r = await supportApi.autoResolve(tx.transactionId, action);
      setSupport(`${r.classification} ${r.message}${r.ticketId ? ` (Ticket #${r.ticketId})` : ''}`);
      if (action === 'RETRY' && r.suggestedCardId) {
        const alt = offers.find((o) => o.id === r.suggestedCardId);
        if (alt) {
          setSupportOpen(false);
          pickCard(alt);
        }
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Support resolution failed');
    } finally {
      setBusy(false);
    }
  }

  const checks = selected
    ? [
        { label: 'Card active', ok: selected.active },
        { label: 'Bank health', ok: !selected.bankMaintenance },
        {
          label: 'Amount within limits',
          ok:
            amountPaise >= selected.minAmountPaise &&
            amountPaise <= Math.min(selected.maxAmountPaise, selected.dailyLimitPaise),
        },
        {
          label: funding === 'UPI' ? 'UPI funding selected' : 'Wallet balance covers hold',
          ok: funding === 'UPI' || shortfall === 0,
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <AnimatePresence>{error && <ErrorBanner message={error} />}</AnimatePresence>

      <WalletHero
        balance={balance}
        bestSavingPaise={bestSaving}
        busy={busy}
        onAddMoney={() => {
          setTopupRupees(shortfall > 0 ? String(Math.ceil(shortfall / 100)) : '1000');
          setTopupOpen(true);
        }}
      />

      <motion.section variants={fadeUp} initial="hidden" animate="show" custom={1} className={panelCls}>
        <Stepper step={step} />
      </motion.section>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_400px]">
        {/* Left: filters + cards */}
        <motion.section variants={fadeUp} initial="hidden" animate="show" custom={2} className={panelCls}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight text-white">1 · Pick a card</h2>
            <div className="flex rounded-full border border-white/10 bg-white/[0.04] p-1">
              {(
                [
                  ['AMAZON', 'Amazon'],
                  ['FLIPKART', 'Flipkart'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setMerchant(value)}
                  className={`relative rounded-full px-4 py-1.5 text-[13px] font-bold transition ${merchant === value ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  {merchant === value && (
                    <motion.span
                      layoutId="merchant-pill"
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    />
                  )}
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 [&_select]:px-2.5 [&_select]:text-[13px] sm:[&_select]:px-3.5 sm:[&_select]:text-sm">
            <select
              className={selectCls}
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value)}
              aria-label="Bank filter"
            >
              <option value="">All banks</option>
              {banks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <select
              className={selectCls}
              value={networkFilter}
              onChange={(e) => setNetworkFilter(e.target.value)}
              aria-label="Network filter"
            >
              <option value="">All networks</option>
              <option>VISA</option>
              <option>MASTERCARD</option>
              <option>RUPAY</option>
              <option>AMEX</option>
            </select>
            <select
              className={selectCls}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Card type filter"
            >
              <option value="">Credit + Debit</option>
              <option>CREDIT</option>
              <option>DEBIT</option>
            </select>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {offers.map((o, i) => (
              <VisualBankCard
                key={o.id}
                offer={o}
                index={i}
                selected={selected?.id === o.id}
                onClick={() => pickCard(o)}
              />
            ))}
            {offers.length === 0 && (
              <p className="rounded-2xl border border-dashed border-white/15 px-4 py-10 text-center text-sm text-slate-400 sm:col-span-2">
                No offers match these filters for {formatInr(debouncedPaise)}.
              </p>
            )}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Tokenized, masked cards only — CardPool never sees or stores a raw card number or CVV.
          </p>
        </motion.section>

        {/* Right: amount + breakdown + pre-check + pay + OTP */}
        <motion.section
          variants={fadeUp}
          initial="hidden"
          animate="show"
          custom={3}
          className={`${panelCls} lg:sticky lg:top-24`}
        >
          <h2 className="text-lg font-extrabold tracking-tight text-white">2 · Amount &amp; pre-check</h2>

          <AmountInput
            value={amountRupees}
            onChange={setAmountRupees}
            amountPaise={amountPaise}
            error={amountError}
            limitsHint={
              selected
                ? `${selected.displayName} limits: ${formatInr(selected.minAmountPaise)}–${formatInr(selected.maxAmountPaise)} · daily ${formatInr(selected.dailyLimitPaise)}`
                : undefined
            }
          />
          <Breakdown amountPaise={amountPaise} discountPaise={estDiscount} feePaise={COMMISSION_PAISE} />

          {/* Funding */}
          <p className={`${labelCls} mt-5 block`} id="funding-label">
            3 · Fund the hold
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-labelledby="funding-label">
            {(
              [
                ['WALLET', 'Wallet'],
                ['UPI', 'UPI'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                onClick={() => setFunding(value)}
                className={`rounded-2xl border px-4 py-3 text-left transition active:scale-[.98] ${
                  funding === value
                    ? 'border-indigo-400/60 bg-indigo-400/12 ring-1 ring-indigo-400/40'
                    : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
                }`}
              >
                <span className="block text-sm font-extrabold text-white">{label}</span>
                <span className="tnum mt-0.5 block text-xs text-slate-400">
                  {value === 'WALLET'
                    ? `Balance ${balance ? formatInr(balance.availablePaise) : '…'}`
                    : 'Pay via UPI intent'}
                </span>
              </button>
            ))}
          </div>
          {shortfall > 0 && funding === 'WALLET' && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/[0.07] px-4 py-3 text-sm text-amber-100"
            >
              <span className="tnum">
                Wallet is short by <strong>{formatInr(shortfall)}</strong>
              </span>
              <button
                className={mintBtnCls}
                disabled={busy}
                onClick={() => {
                  setTopupRupees(String(Math.ceil(shortfall / 100)));
                  setTopupOpen(true);
                }}
              >
                Add {formatInr(shortfall)}
              </button>
            </motion.div>
          )}

          {selected && (
            <PreCheckChecklist
              cardName={selected.displayName}
              rules={checks}
              precheck={precheck}
              busy={busy}
            />
          )}

          <div className="mt-5 flex gap-2">
            {selected && (
              <button
                className={ghostCls}
                disabled={busy}
                onClick={() => void runPrecheck(selected, amountPaise, funding, merchant)}
              >
                Re-check
              </button>
            )}
            <button
              className={`${mintBtnCls} flex-1 py-3 text-[15px]`}
              disabled={
                busy ||
                !selected ||
                !!amountError ||
                precheck?.status !== 'ELIGIBLE' ||
                tx?.status === 'OTP_PENDING'
              }
              onClick={() => void initiate()}
            >
              {selected
                ? `Pay ${formatInr(amountPaise + COMMISSION_PAISE)} incl. ₹5 fee`
                : 'Pick a card to continue'}
            </button>
          </div>

          {/* Step 4: OTP / receipt / failure */}
          <AnimatePresence initial={false}>
            {tx && (
              <motion.div
                key={`tx-${tx.transactionId}-${tx.status}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="mt-5 border-t border-white/[0.08] pt-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-extrabold text-white">4 · OTP &amp; receipt</h3>
                  <Pill tone={statusTone(tx.status)}>{tx.status}</Pill>
                </div>
                <p className="tnum mt-2 text-[13px] leading-relaxed text-slate-400">
                  Transaction #{tx.transactionId} · {tx.merchant} · {formatInr(tx.amountPaise)} + ₹5 fee
                  {selected
                    ? ` · ${selected.displayName} •••• •••• •••• ${selected.maskedPan.replace(/[^0-9]/g, '').slice(-4)}`
                    : ''}
                </p>

                {tx.status === 'OTP_PENDING' && (
                  <div className="mt-4">
                    <p className={labelCls}>Bank OTP · sandbox 123456</p>
                    <div className="mt-2.5">
                      <OtpInput value={otp} onChange={setOtp} />
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      Wrong OTP ×3 demos the failure fallback. OTPs are hash-verified, never stored in
                      plaintext.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        className={`${mintBtnCls} flex-1`}
                        disabled={busy || otp.length !== 6}
                        onClick={() => void verifyOtp()}
                      >
                        Verify OTP &amp; pay
                      </button>
                      <button
                        className={ghostCls}
                        disabled={busy}
                        onClick={async () => {
                          const r = await transactionsApi.cancel(tx.transactionId).catch((e: Error) => {
                            setError(e.message);
                            return null;
                          });
                          if (r) setTx(r);
                          await refresh();
                        }}
                      >
                        Cancel · release hold
                      </button>
                    </div>
                  </div>
                )}

                {tx.status === 'SUCCEEDED' && (
                  <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] p-4 text-center">
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                      className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-400 text-2xl font-black text-emerald-950"
                    >
                      ✓
                    </motion.span>
                    <p className="mt-3 font-extrabold text-emerald-100">Payment succeeded</p>
                    <p className="tnum mt-1 text-sm leading-relaxed text-emerald-200/90">
                      Wallet debited {formatInr(tx.amountPaise + tx.commissionPaise)} (amount + ₹5
                      commission). Card discount {formatInr(tx.discountPaise)}.
                    </p>
                  </div>
                )}

                {failed && (
                  <div className="mt-4 rounded-2xl border border-rose-400/25 bg-rose-400/[0.07] p-4">
                    <p className="text-sm leading-relaxed text-rose-100">
                      <strong>Support Agent:</strong> {tx.failureReason ?? 'Payment did not complete.'} Your
                      hold was released in full — zero loss, no commission charged.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className={btnCls} disabled={busy} onClick={() => void autoResolve('RETRY')}>
                        1-click retry · next-best card
                      </button>
                      <button className={ghostCls} disabled={busy} onClick={() => void autoResolve('REFUND')}>
                        Confirm refund
                      </button>
                      <button className={ghostCls} onClick={() => setSupportOpen(true)}>
                        Support details
                      </button>
                    </div>
                    {support && <p className="mt-3 text-sm text-rose-100">{support}</p>}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <motion.section variants={fadeUp} initial="hidden" animate="show" custom={4} className={panelCls}>
          <h2 className="mb-4 text-base font-extrabold text-white">Support tickets</h2>
          {tickets.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center text-sm text-slate-500">
              No tickets — smooth sailing.
            </p>
          ) : (
            <TicketTable tickets={tickets} />
          )}
        </motion.section>
        <motion.section variants={fadeUp} initial="hidden" animate="show" custom={5} className={panelCls}>
          <h2 className="mb-4 text-base font-extrabold text-white">
            Wallet ledger <span className="font-medium text-slate-500">· double-entry</span>
          </h2>
          <LedgerTable entries={ledger} searchable />
        </motion.section>
      </div>

      <TopUpModal
        open={topupOpen}
        rupees={topupRupees}
        busy={busy}
        onClose={() => setTopupOpen(false)}
        onRupeesChange={setTopupRupees}
        onConfirm={(paise) => void topUp(paise)}
      />

      <SupportDrawer
        open={supportOpen}
        tx={tx}
        tickets={tickets}
        supportMessage={support}
        busy={busy}
        onClose={() => setSupportOpen(false)}
        onAutoResolve={(action) => void autoResolve(action)}
      />
    </div>
  );
}
