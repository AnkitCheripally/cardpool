import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, MotionConfig, animate, motion, useReducedMotion } from 'framer-motion';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  api, inr, loadAuth, saveAuth, ApiError,
  type AuthState, type Bank, type CardOffer, type LedgerEntry, type Metrics, type PreCheck, type Ticket, type Tx,
} from './api';

/* ------------------------------------------------------------------ */
/* Design tokens                                                       */
/* ------------------------------------------------------------------ */
const inputCls =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 ' +
  'outline-none transition focus:border-indigo-400/60 focus:bg-white/[0.06] focus:ring-2 focus:ring-indigo-500/30 tnum';
const selectCls = `${inputCls} appearance-none [&>option]:bg-ink`;
const btnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2.5 text-sm font-semibold text-white ' +
  'shadow-[0_10px_28px_-10px_rgba(99,102,241,.8)] transition hover:brightness-110 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none';
const mintBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-semibold text-white ' +
  'shadow-[0_10px_28px_-10px_rgba(16,185,129,.8)] transition hover:brightness-110 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none';
const ghostCls =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm font-medium text-slate-200 ' +
  'transition hover:bg-white/[0.09] active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40';
const panelCls = 'glass rounded-3xl p-5 sm:p-6';
const labelCls = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400';
const FEE_PAISE = 500;

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number = 0) => ({
    opacity: 1, y: 0,
    transition: { delay: Math.min(i, 8) * 0.06, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <div className="flex items-center gap-3">
      <div className={`${size === 'lg' ? 'h-12 w-12 rounded-2xl text-xl' : 'h-10 w-10 rounded-xl text-lg'} grid place-items-center bg-gradient-to-br from-indigo-500 via-violet-500 to-emerald-500 font-black text-white shadow-lift`}>
        ₹
      </div>
      <div>
        <p className={`${size === 'lg' ? 'text-3xl' : 'text-xl'} font-extrabold tracking-tight text-white`}>
          Card<span className="bg-gradient-to-r from-indigo-300 to-emerald-300 bg-clip-text text-transparent">Pool</span>
        </p>
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">Card offers · flat ₹5 · sandbox</p>
      </div>
    </div>
  );
}

function Pill({ tone, children }: { tone: 'mint' | 'indigo' | 'amber' | 'rose' | 'slate'; children: ReactNode }) {
  const tones = {
    mint: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
    indigo: 'border-indigo-400/30 bg-indigo-400/10 text-indigo-300',
    amber: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
    rose: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
    slate: 'border-white/10 bg-white/[0.05] text-slate-300',
  } as const;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

function statusTone(status: string): 'mint' | 'indigo' | 'amber' | 'rose' | 'slate' {
  if (['SUCCEEDED', 'RESOLVED', 'ELIGIBLE', 'CREDIT'].includes(status)) return 'mint';
  if (['OTP_PENDING', 'OPEN', 'IN_PROGRESS', 'PENDING'].includes(status)) return 'amber';
  if (['FAILED', 'TIMEOUT', 'MISMATCHED', 'CANCELLED', 'REJECTED', 'DEBIT'].includes(status)) return 'rose';
  return 'slate';
}

/** Animated ₹ count-up (paise in, formatted out). */
function CountUp({ paise, className }: { paise: number; className?: string }) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(paise);
  const prev = useRef(paise);
  useEffect(() => {
    if (reduce) { setDisplay(paise); prev.current = paise; return; }
    const controls = animate(prev.current, paise, {
      duration: 0.9, ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    prev.current = paise;
    return () => controls.stop();
  }, [paise, reduce]);
  return <span className={`tnum ${className ?? ''}`}>{inr(display)}</span>;
}

function Modal({ open, onClose, title, children, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end bg-black/60 p-0 backdrop-blur-sm sm:place-items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className={`glass w-full ${wide ? 'max-w-2xl' : 'max-w-md'} rounded-t-3xl bg-ink/95 p-6 sm:rounded-3xl`}
            initial={{ opacity: 0, y: 36, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">{title}</h3>
              <button className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-slate-300 transition hover:bg-white/10"
                onClick={onClose} aria-label="Close">✕</button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Drawer({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.aside
            className="glass absolute right-0 top-0 flex h-full w-full max-w-md flex-col overflow-y-auto bg-ink/95 p-6"
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">{title}</h3>
              <button className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/[0.05] text-slate-300 transition hover:bg-white/10"
                onClick={onClose} aria-label="Close">✕</button>
            </div>
            {children}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/* Visual bank card                                                    */
/* ------------------------------------------------------------------ */
const BANK_GRADIENTS: Array<[RegExp, string]> = [
  [/hdfc/i, 'from-[#0b2a6b] via-[#1147b8] to-[#0ea5e9]'],
  [/sbi|state bank/i, 'from-[#1e1b4b] via-[#4338ca] to-[#06b6d4]'],
  [/icici/i, 'from-[#450a0a] via-[#b91c1c] to-[#f97316]'],
  [/axis/i, 'from-[#3b0764] via-[#86198f] to-[#db2777]'],
  [/kotak/i, 'from-[#082f49] via-[#0369a1] to-[#2dd4bf]'],
  [/showcase/i, 'from-[#052e2b] via-[#0f766e] to-[#a3e635]'],
];
function bankGradient(bankName: string) {
  for (const [re, g] of BANK_GRADIENTS) if (re.test(bankName)) return g;
  const fallbacks = [
    'from-[#111827] via-[#374151] to-[#6366f1]',
    'from-[#1c1917] via-[#44403c] to-[#d97706]',
    'from-[#0f172a] via-[#155e75] to-[#34d399]',
  ];
  let h = 0; for (const c of bankName) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return fallbacks[h % fallbacks.length];
}
const last4 = (masked: string) => masked.replace(/[^0-9]/g, '').slice(-4) || '••••';
const prettyMasked = (masked: string) => `•••• •••• •••• ${last4(masked)}`;

function ChipIcon() {
  return (
    <svg width="34" height="25" viewBox="0 0 34 25" fill="none" aria-hidden>
      <rect x="1" y="1" width="32" height="23" rx="5" fill="url(#chipg)" stroke="rgba(0,0,0,.35)" />
      <path d="M1 8.5h10M1 16.5h10M23 8.5h10M23 16.5h10M11 1v23M23 1v23" stroke="rgba(0,0,0,.35)" strokeWidth="1.2" />
      <defs><linearGradient id="chipg" x1="0" y1="0" x2="34" y2="25">
        <stop stopColor="#fde68a" /><stop offset="1" stopColor="#d97706" />
      </linearGradient></defs>
    </svg>
  );
}

function NetworkBadge({ network }: { network: string }) {
  if (network === 'MASTERCARD') {
    return (
      <span className="flex items-center" aria-label="Mastercard">
        <span className="h-6 w-6 rounded-full bg-[#eb001b]/90" />
        <span className="-ml-2.5 h-6 w-6 rounded-full bg-[#f79e1b]/85 mix-blend-screen" />
      </span>
    );
  }
  const label = network === 'RUPAY' ? 'RuPay' : network === 'AMEX' ? 'AMEX' : 'VISA';
  return <span className="text-base font-black italic tracking-wide text-white drop-shadow">{label}</span>;
}

function BankCardVisual({ offer, selected, onClick, index }: {
  offer: CardOffer; selected: boolean; onClick?: () => void; index: number;
}) {
  const pct = offer.discountBasisPoints / 100;
  return (
    <motion.button
      type="button" onClick={onClick} variants={fadeUp} custom={index}
      initial="hidden" animate="show"
      whileHover={{ y: -5, rotateX: 4, rotateY: -3 }} whileTap={{ scale: 0.985 }}
      style={{ transformPerspective: 900 }}
      className={`group relative w-full overflow-hidden rounded-3xl bg-gradient-to-br ${bankGradient(offer.bankName)} p-5 text-left text-white transition-shadow ${selected ? 'shadow-glow ring-2 ring-emerald-300/80' : 'shadow-lift ring-1 ring-white/15 hover:ring-white/35'}`}
      aria-pressed={selected}>
      {/* mesh glow */}
      <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-black/25 blur-3xl" />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">{offer.bankName}</p>
            <p className="mt-0.5 text-[15px] font-bold leading-snug">{offer.displayName}</p>
          </div>
          <NetworkBadge network={offer.network} />
        </div>
        <div className="mt-5 flex items-center justify-between">
          <ChipIcon />
          <span className="rounded-full bg-black/25 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white/90">
            {offer.cardType}
          </span>
        </div>
        <p className="tnum mt-3 text-[17px] font-semibold tracking-[0.14em] drop-shadow">{prettyMasked(offer.maskedPan)}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-300 px-2.5 py-1 text-[11px] font-extrabold text-emerald-950">
            Save {inr(offer.estimatedDiscountPaise)}
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
            {pct.toFixed(offer.discountBasisPoints % 100 === 0 ? 0 : 2)}% off · up to {inr(offer.maxDiscountPaise)}
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">₹5 fee</span>
          {offer.bankMaintenance
            ? <span className="rounded-full bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white">Bank maintenance</span>
            : <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">● Eligible</span>}
          {!offer.active && <span className="rounded-full bg-slate-900/70 px-2.5 py-1 text-[11px] font-bold">Inactive</span>}
          {selected && <span className="ml-auto grid h-6 w-6 place-items-center rounded-full bg-emerald-300 text-xs font-black text-emerald-950">✓</span>}
        </div>
        <p className="tnum mt-3 text-[11px] text-white/70">
          {inr(offer.minAmountPaise)}–{inr(offer.maxAmountPaise)} per order · daily limit {inr(offer.dailyLimitPaise)} · token {offer.tokenId}
        </p>
      </div>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Stepper + OTP                                                       */
/* ------------------------------------------------------------------ */
const STEPS = ['Pick card', 'Amount & pre-check', 'Wallet / UPI & hold', 'OTP & receipt'];
function Stepper({ step }: { step: number }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 sm:gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? 'done' : n === step ? 'current' : 'todo';
          return (
            <div key={label} className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
              <motion.span
                animate={state === 'current' ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                transition={{ duration: 0.5 }}
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold transition-colors ${
                  state === 'done' ? 'bg-emerald-400 text-emerald-950'
                    : state === 'current' ? 'bg-indigo-500 text-white shadow-[0_0_0_4px_rgba(99,102,241,.25)]'
                    : 'border border-white/15 bg-white/[0.04] text-slate-400'}`}>
                {state === 'done' ? '✓' : n}
              </motion.span>
              <span className={`hidden truncate text-xs font-semibold md:block ${state === 'todo' ? 'text-slate-500' : 'text-slate-100'}`}>{label}</span>
              {n < STEPS.length && <span className="h-px flex-1 bg-white/10" />}
            </div>
          );
        })}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400"
          animate={{ width: `${(step / STEPS.length) * 100}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} />
      </div>
      <p className="mt-2 text-xs font-semibold text-slate-300 md:hidden">Step {step} of 4 — {STEPS[step - 1]}</p>
    </div>
  );
}

function OtpInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = value.padEnd(6, ' ').slice(0, 6).split('');
  function setDigit(i: number, ch: string) {
    const clean = ch.replace(/\D/g, '');
    if (!clean) { onChange((value.slice(0, i) + value.slice(i + 1)).slice(0, 6)); return; }
    const next = (value.slice(0, i) + clean + value.slice(i + clean.length)).slice(0, 6);
    onChange(next);
    refs.current[Math.min(5, i + clean.length)]?.focus();
  }
  return (
    <div className="flex gap-2" role="group" aria-label="6-digit OTP">
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }}
          className="tnum h-14 w-11 rounded-2xl border border-white/12 bg-white/[0.05] text-center text-xl font-extrabold text-white outline-none transition focus:border-emerald-300/70 focus:ring-2 focus:ring-emerald-400/30 sm:w-12"
          inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={6}
          value={d.trim()} aria-label={`OTP digit ${i + 1}`}
          onChange={(e) => setDigit(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !digits[i].trim() && i > 0) refs.current[i - 1]?.focus();
          }}
          onPaste={(e) => { e.preventDefault(); setDigit(0, e.clipboardData.getData('text')); }} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ledger / ticket tables                                              */
/* ------------------------------------------------------------------ */
function LedgerTable({ entries, searchable }: { entries: LedgerEntry[]; searchable?: boolean }) {
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const rows = entries.filter((e) =>
    !q || `${e.reference} ${e.entryType} ${e.direction} ${e.bucket} ${e.description}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      {searchable && (
        <input className={`${inputCls} mb-3 max-w-xs`} placeholder="Search reference, type, bucket…"
          value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      <div className="scroll-thin overflow-x-auto rounded-2xl border border-white/[0.07]">
        <table className="w-full min-w-[560px] text-left text-[13px]">
          <thead>
            <tr className="bg-white/[0.04] text-[11px] uppercase tracking-wider text-slate-400">
              <th className="px-3.5 py-2.5 font-semibold">Reference</th>
              <th className="px-3.5 py-2.5 font-semibold">Type</th>
              <th className="px-3.5 py-2.5 font-semibold">Direction</th>
              <th className="px-3.5 py-2.5 font-semibold">Bucket</th>
              <th className="px-3.5 py-2.5 text-right font-semibold">Amount</th>
              <th className="px-3.5 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <Fragment key={e.id}>
                <tr className="border-t border-white/[0.05] transition hover:bg-white/[0.03]">
                  <td className="tnum px-3.5 py-2.5 font-mono text-xs text-slate-300">{e.reference}</td>
                  <td className="px-3.5 py-2.5 font-medium text-slate-100">{e.entryType}</td>
                  <td className="px-3.5 py-2.5"><Pill tone={statusTone(e.direction)}>{e.direction}</Pill></td>
                  <td className="px-3.5 py-2.5 text-slate-400">{e.bucket}</td>
                  <td className={`tnum px-3.5 py-2.5 text-right font-bold ${e.direction === 'CREDIT' ? 'text-emerald-300' : 'text-slate-100'}`}>
                    {e.direction === 'CREDIT' ? '+' : '−'}{inr(e.amountPaise)}
                  </td>
                  <td className="px-2 py-2.5">
                    <button className="rounded-lg px-2 py-1 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
                      onClick={() => setOpenId(openId === e.id ? null : e.id)} aria-label="Toggle details">
                      {openId === e.id ? '▴' : '▾'}
                    </button>
                  </td>
                </tr>
                {openId === e.id && (
                  <tr key={`${e.id}-d`} className="border-t border-white/[0.05] bg-white/[0.02]">
                    <td colSpan={6} className="tnum px-3.5 py-2.5 text-xs text-slate-400">
                      Wallet #{e.walletId} · {new Date(e.createdAt).toLocaleString('en-IN')} · {e.description || '—'}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="px-3.5 py-6 text-center text-sm text-slate-500">No ledger entries match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TicketTable({ tickets, showUser }: { tickets: Ticket[]; showUser?: boolean }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const rows = tickets.filter((t) =>
    (!status || t.status === status) &&
    (!q || `${t.id} ${t.category} ${t.summary}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="Search tickets…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={`${selectCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option><option>OPEN</option><option>IN_PROGRESS</option><option>RESOLVED</option>
        </select>
      </div>
      <div className="scroll-thin overflow-x-auto rounded-2xl border border-white/[0.07]">
        <table className="w-full min-w-[520px] text-left text-[13px]">
          <thead>
            <tr className="bg-white/[0.04] text-[11px] uppercase tracking-wider text-slate-400">
              <th className="px-3.5 py-2.5 font-semibold">Ticket</th>
              <th className="px-3.5 py-2.5 font-semibold">Status</th>
              <th className="px-3.5 py-2.5 font-semibold">Category</th>
              <th className="px-3.5 py-2.5 font-semibold">Summary</th>
              <th className="px-3.5 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <Fragment key={t.id}>
                <tr className="border-t border-white/[0.05] transition hover:bg-white/[0.03]">
                  <td className="tnum px-3.5 py-2.5 font-bold text-white">#{t.id}</td>
                  <td className="px-3.5 py-2.5"><Pill tone={statusTone(t.status)}>{t.status}</Pill></td>
                  <td className="px-3.5 py-2.5 text-slate-300">{t.category}</td>
                  <td className="max-w-[320px] truncate px-3.5 py-2.5 text-slate-300">{t.summary}</td>
                  <td className="px-2 py-2.5">
                    <button className="rounded-lg px-2 py-1 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
                      onClick={() => setOpenId(openId === t.id ? null : t.id)} aria-label="Toggle details">
                      {openId === t.id ? '▴' : '▾'}
                    </button>
                  </td>
                </tr>
                {openId === t.id && (
                  <tr key={`${t.id}-d`} className="border-t border-white/[0.05] bg-white/[0.02]">
                    <td colSpan={5} className="tnum px-3.5 py-2.5 text-xs leading-relaxed text-slate-400">
                      {showUser && <>User #{t.userId} · </>}Transaction {t.transactionId ?? '—'} ·{' '}
                      {new Date(t.createdAt).toLocaleString('en-IN')}
                      <br />{t.summary}
                      {t.resolution && <><br /><span className="text-emerald-300">{t.resolution}</span></>}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={5} className="px-3.5 py-6 text-center text-sm text-slate-500">No tickets match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App shell + auth                                                    */
/* ------------------------------------------------------------------ */
export default function App() {
  const [auth, setAuth] = useState<AuthState | null>(() => loadAuth());
  const updateAuth = useCallback((a: AuthState | null) => { saveAuth(a); setAuth(a); }, []);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [auth?.email, auth?.role]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="aurora relative min-h-screen overflow-x-clip">
        <div className="aurora-orb pointer-events-none absolute -top-32 right-[8%] h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="aurora-orb pointer-events-none absolute bottom-[-120px] left-[4%] h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl" style={{ animationDelay: '-6s' }} />
        <div className="relative">
          {!auth ? <AuthScreen onAuth={updateAuth} /> : (
            <div className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
              <header className="sticky top-0 z-40 -mx-4 border-b border-white/[0.06] bg-obsidian/70 px-4 py-3.5 backdrop-blur-xl sm:-mx-6 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Logo />
                  <div className="flex items-center gap-2.5 text-sm">
                    <Pill tone={auth.role === 'ADMIN' ? 'indigo' : auth.role === 'SUPPORT_AGENT' ? 'amber' : 'mint'}>{auth.role}</Pill>
                    <span className="tnum hidden text-slate-400 sm:inline">{auth.email}</span>
                    <button className={ghostCls} onClick={async () => {
                      try { await api('/api/v1/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: auth.refreshToken }) }, auth); } catch { /* ignore */ }
                      updateAuth(null);
                    }}>Logout</button>
                  </div>
                </div>
              </header>
              <motion.main key={auth.role} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="pt-6">
                {auth.role === 'ADMIN' || auth.role === 'SUPPORT_AGENT'
                  ? <AdminDashboard auth={auth} onAuth={updateAuth} />
                  : <UserFlow auth={auth} onAuth={updateAuth} />}
              </motion.main>
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}

const SANDBOX_ACCOUNTS = [
  { role: 'User', email: 'user@cardpool.local', password: 'User@12345' },
  { role: 'Admin', email: 'admin@cardpool.local', password: 'Admin@123' },
  { role: 'Support', email: 'support@cardpool.local', password: 'Support@123' },
];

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
    <div className="mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2">
      <motion.section variants={fadeUp} initial="hidden" animate="show" custom={0} className="hidden lg:block">
        <Logo size="lg" />
        <h1 className="mt-10 text-5xl font-extrabold leading-[1.05] tracking-tight text-white">
          Every bank offer.<br />
          <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-emerald-300 bg-clip-text text-transparent">One flat ₹5 fee.</span>
        </h1>
        <p className="mt-5 max-w-md text-base leading-relaxed text-slate-400">
          Discover eligible card discounts on Amazon &amp; Flipkart, fund a hold from your wallet or UPI,
          and pay with a tokenized card — no raw card numbers, ever. Failure? Your hold is released in full.
        </p>
        <div className="mt-8 grid max-w-md grid-cols-3 gap-3">
          {[
            ['₹5', 'flat commission'],
            ['0', 'raw PAN / CVV stored'],
            ['100%', 'hold released on failure'],
          ].map(([v, l]) => (
            <div key={l} className="glass rounded-2xl p-4">
              <p className="tnum text-2xl font-extrabold text-white">{v}</p>
              <p className="mt-1 text-[11px] font-medium leading-tight text-slate-400">{l}</p>
            </div>
          ))}
        </div>
      </motion.section>

      <motion.section variants={fadeUp} initial="hidden" animate="show" custom={1} className="mx-auto w-full max-w-md">
        <div className="mb-6 lg:hidden"><Logo size="lg" /></div>
        <div className="glass rounded-[28px] p-6 sm:p-8">
          <h2 className="text-2xl font-extrabold tracking-tight text-white">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">Sandbox environment — demo money only.</p>

          <div className="relative mt-6 grid grid-cols-2 rounded-2xl border border-white/10 bg-white/[0.04] p-1">
            {(['login', 'register'] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)}
                className={`relative rounded-xl py-2 text-sm font-semibold capitalize transition ${mode === m ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                {mode === m && (
                  <motion.span layoutId="auth-tab" className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500"
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />
                )}
                <span className="relative">{m}</span>
              </button>
            ))}
          </div>

          <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
            <AnimatePresence initial={false}>
              {mode === 'register' && (
                <motion.div key="name" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                  <input className={inputCls} placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
                </motion.div>
              )}
            </AnimatePresence>
            <input className={inputCls} placeholder="Email" type="email" value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <input className={inputCls} placeholder="Password" type="password" value={password}
              onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
            {error && (
              <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-3.5 py-2.5 text-sm text-rose-200">{error}</motion.p>
            )}
            <button className={`${btnCls} w-full py-3 text-[15px]`} disabled={busy} type="submit">
              {busy ? 'Please wait…' : mode === 'login' ? 'Login to CardPool' : 'Create account'}
            </button>
          </form>

          <div className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200">Sandbox demo accounts — tap to fill</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {SANDBOX_ACCOUNTS.map((a) => (
                <button key={a.role}
                  className={`rounded-xl border px-2 py-2.5 text-xs font-bold transition active:scale-[.97] ${
                    email === a.email
                      ? 'border-amber-300/50 bg-amber-300/15 text-amber-100'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.09]'}`}
                  onClick={() => { setMode('login'); setEmail(a.email); setPassword(a.password); }}>
                  {a.role}
                </button>
              ))}
            </div>
            <p className="tnum mt-3 text-xs leading-relaxed text-amber-100/80">
              {email} · Sandbox OTP <strong className="text-amber-100">123456</strong>
            </p>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">Tokenized cards only · double-entry ledger · PCI-DSS aligned design</p>
      </motion.section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* User flow                                                           */
/* ------------------------------------------------------------------ */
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
  const [topupOpen, setTopupOpen] = useState(false);
  const [topupRupees, setTopupRupees] = useState('1000');
  const [supportOpen, setSupportOpen] = useState(false);

  const amountPaise = Math.round((parseFloat(amountRupees) || 0) * 100);
  const [debouncedPaise, setDebouncedPaise] = useState(amountPaise);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedPaise(amountPaise), 350);
    return () => clearTimeout(t);
  }, [amountPaise]);

  const shortfall = balance ? Math.max(0, amountPaise + FEE_PAISE - balance.availablePaise) : 0;
  const bestSaving = offers.reduce((m, o) => Math.max(m, o.estimatedDiscountPaise), 0);
  const estDiscount = precheck && selected
    ? precheck.estimatedDiscountPaise
    : selected ? selected.estimatedDiscountPaise : bestSaving;
  const failed = tx && ['FAILED', 'TIMEOUT', 'MISMATCHED', 'CANCELLED'].includes(tx.status);
  const step = tx ? 4 : selected ? (precheck?.status === 'ELIGIBLE' ? 3 : 2) : 1;

  const amountError = useMemo(() => {
    if (amountRupees === '' || amountPaise <= 0) return 'Enter an order amount greater than ₹0.';
    if (selected && amountPaise < selected.minAmountPaise)
      return `Below this card's minimum of ${inr(selected.minAmountPaise)}.`;
    if (selected && amountPaise > selected.maxAmountPaise)
      return `Above this card's per-order maximum of ${inr(selected.maxAmountPaise)}.`;
    if (selected && amountPaise > selected.dailyLimitPaise)
      return `Above this card's daily limit of ${inr(selected.dailyLimitPaise)}.`;
    return '';
  }, [amountRupees, amountPaise, selected]);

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
    const params = new URLSearchParams({ merchant, amountPaise: String(debouncedPaise) });
    if (bankFilter) params.set('bank', bankFilter);
    if (networkFilter) params.set('network', networkFilter);
    if (typeFilter) params.set('cardType', typeFilter);
    try {
      const list = await api<CardOffer[]>(`/api/v1/cards/offers?${params}`, {}, auth, onAuth);
      setOffers(list);
      setSelected((prev) => (prev ? list.find((o) => o.id === prev.id) ?? prev : prev));
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load offers'); }
  }, [auth, onAuth, merchant, debouncedPaise, bankFilter, networkFilter, typeFilter]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { void loadOffers(); }, [loadOffers]);

  const banks = useMemo(() => [...new Set(offers.map((o) => o.bankName))], [offers]);

  const runPrecheck = useCallback(async (card: CardOffer, amt: number, fund: string, merch: string) => {
    setBusy(true);
    try {
      setPrecheck(await api<PreCheck>('/api/v1/transactions/precheck', {
        method: 'POST',
        body: JSON.stringify({ cardId: card.id, merchant: merch, amountPaise: amt, fundingSource: fund }),
      }, auth, onAuth));
    } catch (e) { setError(e instanceof Error ? e.message : 'Pre-check failed'); }
    finally { setBusy(false); }
  }, [auth, onAuth]);

  function pickCard(card: CardOffer) {
    setSelected(card); setTx(null); setSupport(''); setError(''); setOtp('');
    void runPrecheck(card, amountPaise, funding, merchant);
  }

  // Re-run pre-check (debounced) when amount / funding / merchant changes after a card is picked.
  useEffect(() => {
    if (!selected || tx) return;
    const t = setTimeout(() => { void runPrecheck(selected, debouncedPaise, funding, merchant); }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedPaise, funding, merchant]);

  async function topUp(paise: number) {
    setBusy(true); setError('');
    try {
      const t = await api<{ topupId: number }>('/api/v1/wallet/topup/initiate', {
        method: 'POST', body: JSON.stringify({ amountPaise: paise, method: 'UPI' }),
      }, auth, onAuth);
      await api(`/api/v1/wallet/topup/${t.topupId}/sandbox-confirm`, { method: 'POST' }, auth, onAuth);
      setTopupOpen(false);
      await refresh();
      if (selected) await runPrecheck(selected, amountPaise, funding, merchant);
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
      setTx(created); setOtp('');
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
        if (alt) { setSupportOpen(false); pickCard(alt); }
      }
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Support resolution failed'); }
    finally { setBusy(false); }
  }

  const checks = selected ? [
    { label: 'Card active', ok: selected.active },
    { label: 'Bank health', ok: !selected.bankMaintenance },
    { label: 'Amount within limits', ok: amountPaise >= selected.minAmountPaise && amountPaise <= Math.min(selected.maxAmountPaise, selected.dailyLimitPaise) },
    { label: funding === 'UPI' ? 'UPI funding selected' : 'Wallet balance covers hold', ok: funding === 'UPI' || shortfall === 0 },
  ] : [];

  return (
    <div className="space-y-5">
      <AnimatePresence>
        {error && (
          <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="rounded-2xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</motion.p>
        )}
      </AnimatePresence>

      {/* Hero wallet */}
      <motion.section variants={fadeUp} initial="hidden" animate="show" custom={0}
        className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-violet-600 to-[#0b1120] p-6 shadow-lift ring-1 ring-white/15 sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-emerald-400/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-indigo-300/20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-200">Wallet balance · sandbox ledger</p>
            <p className="mt-2 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              {balance ? <CountUp paise={balance.availablePaise} /> : '…'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                On hold <span className="tnum font-bold">{balance ? inr(balance.heldPaise) : '…'}</span>
              </span>
              <span className="rounded-full bg-emerald-300/90 px-3 py-1 text-xs font-bold text-emerald-950">
                Best saving on this order <span className="tnum">{inr(bestSaving)}</span>
              </span>
            </div>
          </div>
          <button className="rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-indigo-700 shadow-lift transition hover:bg-indigo-50 active:scale-[.98] disabled:opacity-50"
            disabled={busy} onClick={() => { setTopupRupees(shortfall > 0 ? String(Math.ceil(shortfall / 100)) : '1000'); setTopupOpen(true); }}>
            + Add money via UPI
          </button>
        </div>
      </motion.section>

      <motion.section variants={fadeUp} initial="hidden" animate="show" custom={1} className={panelCls}>
        <Stepper step={step} />
      </motion.section>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_400px]">
        {/* Left: filters + cards */}
        <motion.section variants={fadeUp} initial="hidden" animate="show" custom={2} className={panelCls}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight text-white">1 · Pick a card</h2>
            <div className="flex rounded-full border border-white/10 bg-white/[0.04] p-1">
              {([['AMAZON', 'Amazon'], ['FLIPKART', 'Flipkart']] as const).map(([value, label]) => (
                <button key={value} onClick={() => setMerchant(value)}
                  className={`relative rounded-full px-4 py-1.5 text-[13px] font-bold transition ${merchant === value ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                  {merchant === value && (
                    <motion.span layoutId="merchant-pill" className="absolute inset-0 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />
                  )}
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 [&_select]:px-2.5 [&_select]:text-[13px] sm:[&_select]:px-3.5 sm:[&_select]:text-sm">
            <select className={selectCls} value={bankFilter} onChange={(e) => setBankFilter(e.target.value)} aria-label="Bank filter">
              <option value="">All banks</option>
              {banks.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select className={selectCls} value={networkFilter} onChange={(e) => setNetworkFilter(e.target.value)} aria-label="Network filter">
              <option value="">All networks</option><option>VISA</option><option>MASTERCARD</option><option>RUPAY</option><option>AMEX</option>
            </select>
            <select className={selectCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Card type filter">
              <option value="">Credit + Debit</option><option>CREDIT</option><option>DEBIT</option>
            </select>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {offers.map((o, i) => (
              <BankCardVisual key={o.id} offer={o} index={i} selected={selected?.id === o.id} onClick={() => pickCard(o)} />
            ))}
            {offers.length === 0 && (
              <p className="rounded-2xl border border-dashed border-white/15 px-4 py-10 text-center text-sm text-slate-400 sm:col-span-2">
                No offers match these filters for {inr(debouncedPaise)}.
              </p>
            )}
          </div>
          <p className="mt-4 text-xs text-slate-500">Tokenized, masked cards only — CardPool never sees or stores a raw card number or CVV.</p>
        </motion.section>

        {/* Right: amount + breakdown + pre-check + pay + OTP */}
        <motion.section variants={fadeUp} initial="hidden" animate="show" custom={3}
          className={`${panelCls} lg:sticky lg:top-24`}>
          <h2 className="text-lg font-extrabold tracking-tight text-white">2 · Amount &amp; pre-check</h2>

          <label className={`${labelCls} mt-5 block`} htmlFor="amount">Order amount</label>
          <div className={`mt-2 flex items-center gap-2 rounded-2xl border bg-white/[0.04] px-4 transition focus-within:ring-2 ${
            amountError && amountRupees !== ''
              ? 'border-rose-400/50 focus-within:ring-rose-400/25'
              : 'border-white/12 focus-within:border-indigo-400/60 focus-within:ring-indigo-500/25'}`}>
            <span className="text-2xl font-extrabold text-slate-400">₹</span>
            <input id="amount" inputMode="decimal" autoComplete="off" placeholder="0"
              className="tnum w-full bg-transparent py-3.5 text-right text-[34px] font-extrabold leading-none tracking-tight text-white outline-none placeholder:text-slate-600"
              value={amountRupees}
              onChange={(e) => {
                const v = e.target.value.replace(/,/g, '');
                if (/^\d*(\.\d{0,2})?$/.test(v)) setAmountRupees(v);
              }} />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button className="tnum rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1.5 text-[13px] font-bold text-slate-200 transition hover:bg-white/10 active:scale-95"
              onClick={() => setAmountRupees(String((parseFloat(amountRupees) || 0) + 1000))}>+₹1,000</button>
            {[5000, 10000, 25000].map((v) => (
              <button key={v}
                className={`tnum rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition active:scale-95 ${
                  amountPaise === v * 100
                    ? 'border-indigo-400/60 bg-indigo-400/15 text-indigo-200'
                    : 'border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/10'}`}
                onClick={() => setAmountRupees(String(v))}>₹{v.toLocaleString('en-IN')}</button>
            ))}
          </div>
          <AnimatePresence initial={false}>
            {amountError && amountRupees !== '' && (
              <motion.p key="amt-err" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden text-[13px] font-medium text-rose-300">
                <span className="block pt-2">{amountError}</span>
              </motion.p>
            )}
          </AnimatePresence>
          {selected && !amountError && (
            <p className="tnum mt-2 text-xs text-slate-500">
              {selected.displayName} limits: {inr(selected.minAmountPaise)}–{inr(selected.maxAmountPaise)} · daily {inr(selected.dailyLimitPaise)}
            </p>
          )}

          {/* Breakdown */}
          <div className="mt-5 space-y-2 rounded-2xl border border-white/[0.08] bg-black/25 p-4 text-sm">
            <div className="flex justify-between"><span className="text-slate-400">Order amount</span>
              <span className="tnum font-semibold text-slate-100">{inr(amountPaise)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Estimated card discount</span>
              <span className="tnum font-semibold text-emerald-300">−{inr(estDiscount)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">CardPool platform fee</span>
              <span className="tnum font-semibold text-slate-100">+₹5.00</span></div>
            <div className="border-t border-dashed border-white/12 pt-2.5">
              <div className="flex items-baseline justify-between">
                <span className="font-bold text-white">Net payable / total hold</span>
                <span className="tnum text-xl font-extrabold text-white">{inr(amountPaise + FEE_PAISE)}</span>
              </div>
              <p className="tnum mt-1 text-right text-xs text-emerald-300">
                You save {inr(Math.max(0, estDiscount - FEE_PAISE))} after the ₹5 fee
              </p>
            </div>
          </div>

          {/* Funding */}
          <label className={`${labelCls} mt-5 block`}>3 · Fund the hold</label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([['WALLET', 'Wallet'], ['UPI', 'UPI']] as const).map(([value, label]) => (
              <button key={value} onClick={() => setFunding(value)}
                className={`rounded-2xl border px-4 py-3 text-left transition active:scale-[.98] ${
                  funding === value ? 'border-indigo-400/60 bg-indigo-400/12 ring-1 ring-indigo-400/40' : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'}`}>
                <span className="block text-sm font-extrabold text-white">{label}</span>
                <span className="tnum mt-0.5 block text-xs text-slate-400">
                  {value === 'WALLET' ? `Balance ${balance ? inr(balance.availablePaise) : '…'}` : 'Pay via UPI intent'}
                </span>
              </button>
            ))}
          </div>
          {shortfall > 0 && funding === 'WALLET' && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/[0.07] px-4 py-3 text-sm text-amber-100">
              <span className="tnum">Wallet is short by <strong>{inr(shortfall)}</strong></span>
              <button className={mintBtnCls} disabled={busy}
                onClick={() => { setTopupRupees(String(Math.ceil(shortfall / 100))); setTopupOpen(true); }}>
                Add {inr(shortfall)}
              </button>
            </motion.div>
          )}

          {/* Pre-check checklist */}
          <AnimatePresence initial={false}>
            {selected && (
              <motion.div key="precheck" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden">
                <div className="mt-5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                  <div className="flex items-center justify-between">
                    <p className={labelCls}>Pre-check · {selected.displayName}</p>
                    {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-emerald-300" />}
                  </div>
                  <ul className="mt-3 space-y-2">
                    {checks.map((c, i) => (
                      <motion.li key={c.label} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.12 * i, duration: 0.3 }}
                        className="flex items-center gap-2.5 text-sm">
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-black ${
                          c.ok ? 'bg-emerald-400/20 text-emerald-300' : 'bg-rose-400/20 text-rose-300'}`}>
                          {c.ok ? '✓' : '✕'}
                        </span>
                        <span className={c.ok ? 'text-slate-200' : 'text-rose-200'}>{c.label}</span>
                      </motion.li>
                    ))}
                  </ul>
                  {precheck ? (
                    <p className={`mt-3 rounded-xl px-3 py-2 text-[13px] leading-relaxed ${
                      precheck.status === 'ELIGIBLE'
                        ? 'bg-emerald-400/10 text-emerald-200' : 'bg-rose-400/10 text-rose-200'}`}>
                      <strong>{precheck.status}</strong> ({precheck.code}) — {precheck.message}
                      {precheck.suggestedCardId ? ` Suggested alternative card #${precheck.suggestedCardId}.` : ''}
                    </p>
                  ) : <p className="mt-3 text-[13px] text-slate-400">Scanning eligibility…</p>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-5 flex gap-2">
            {selected && (
              <button className={ghostCls} disabled={busy}
                onClick={() => void runPrecheck(selected, amountPaise, funding, merchant)}>Re-check</button>
            )}
            <button className={`${mintBtnCls} flex-1 py-3 text-[15px]`}
              disabled={busy || !selected || !!amountError || precheck?.status !== 'ELIGIBLE' || tx?.status === 'OTP_PENDING'}
              onClick={() => void initiate()}>
              {selected ? `Pay ${inr(amountPaise + FEE_PAISE)} incl. ₹5 fee` : 'Pick a card to continue'}
            </button>
          </div>

          {/* Step 4: OTP / receipt / failure */}
          <AnimatePresence initial={false}>
            {tx && (
              <motion.div key={`tx-${tx.transactionId}-${tx.status}`}
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="mt-5 border-t border-white/[0.08] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-extrabold text-white">4 · OTP &amp; receipt</h3>
                  <Pill tone={statusTone(tx.status)}>{tx.status}</Pill>
                </div>
                <p className="tnum mt-2 text-[13px] leading-relaxed text-slate-400">
                  Transaction #{tx.transactionId} · {tx.merchant} · {inr(tx.amountPaise)} + ₹5 fee
                  {selected ? ` · ${selected.displayName} ${prettyMasked(selected.maskedPan)}` : ''}
                </p>

                {tx.status === 'OTP_PENDING' && (
                  <div className="mt-4">
                    <p className={labelCls}>Bank OTP · sandbox 123456</p>
                    <div className="mt-2.5"><OtpInput value={otp} onChange={setOtp} /></div>
                    <p className="mt-2 text-xs text-slate-500">Wrong OTP ×3 demos the failure fallback. OTPs are hash-verified, never stored in plaintext.</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button className={`${mintBtnCls} flex-1`} disabled={busy || otp.length !== 6} onClick={() => void verifyOtp()}>
                        Verify OTP &amp; pay
                      </button>
                      <button className={ghostCls} disabled={busy} onClick={async () => {
                        const r = await api<Tx>('/api/v1/transactions/cancel', {
                          method: 'POST', body: JSON.stringify({ transactionId: tx.transactionId }),
                        }, auth, onAuth).catch((e: Error) => { setError(e.message); return null; });
                        if (r) setTx(r); await refresh();
                      }}>Cancel · release hold</button>
                    </div>
                  </div>
                )}

                {tx.status === 'SUCCEEDED' && (
                  <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] p-4 text-center">
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                      className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-400 text-2xl font-black text-emerald-950">✓</motion.span>
                    <p className="mt-3 font-extrabold text-emerald-100">Payment succeeded</p>
                    <p className="tnum mt-1 text-sm leading-relaxed text-emerald-200/90">
                      Wallet debited {inr(tx.amountPaise + tx.commissionPaise)} (amount + ₹5 commission).
                      Card discount {inr(tx.discountPaise)}.
                    </p>
                  </div>
                )}

                {failed && (
                  <div className="mt-4 rounded-2xl border border-rose-400/25 bg-rose-400/[0.07] p-4">
                    <p className="text-sm leading-relaxed text-rose-100">
                      <strong>Support Agent:</strong> {tx.failureReason ?? 'Payment did not complete.'}{' '}
                      Your hold was released in full — zero loss, no commission charged.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className={btnCls} disabled={busy} onClick={() => void autoResolve('RETRY')}>1-click retry · next-best card</button>
                      <button className={ghostCls} disabled={busy} onClick={() => void autoResolve('REFUND')}>Confirm refund</button>
                      <button className={ghostCls} onClick={() => setSupportOpen(true)}>Support details</button>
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
          {tickets.length === 0
            ? <p className="rounded-2xl border border-dashed border-white/12 px-4 py-8 text-center text-sm text-slate-500">No tickets — smooth sailing.</p>
            : <TicketTable tickets={tickets} />}
        </motion.section>
        <motion.section variants={fadeUp} initial="hidden" animate="show" custom={5} className={panelCls}>
          <h2 className="mb-4 text-base font-extrabold text-white">Wallet ledger <span className="font-medium text-slate-500">· double-entry</span></h2>
          <LedgerTable entries={ledger} searchable />
        </motion.section>
      </div>

      {/* Top-up modal */}
      <Modal open={topupOpen} onClose={() => setTopupOpen(false)} title="Add money via UPI (sandbox)">
        <label className={labelCls} htmlFor="topup-amount">Amount</label>
        <div className="mt-2 flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.04] px-4 focus-within:border-emerald-400/60 focus-within:ring-2 focus-within:ring-emerald-400/25">
          <span className="text-xl font-extrabold text-slate-400">₹</span>
          <input id="topup-amount" inputMode="decimal" className="tnum w-full bg-transparent py-3 text-right text-3xl font-extrabold text-white outline-none"
            value={topupRupees}
            onChange={(e) => { const v = e.target.value.replace(/,/g, ''); if (/^\d*(\.\d{0,2})?$/.test(v)) setTopupRupees(v); }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {[500, 1000, 5000, 10000].map((v) => (
            <button key={v} className="tnum rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1.5 text-[13px] font-bold text-slate-200 transition hover:bg-white/10 active:scale-95"
              onClick={() => setTopupRupees(String(v))}>₹{v.toLocaleString('en-IN')}</button>
          ))}
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-slate-400">
          Sandbox UPI: the top-up is initiated and confirmed instantly through the payment adapter.
          In production this step is a licensed aggregator / PPI partner checkout.
        </p>
        <button className={`${mintBtnCls} mt-5 w-full py-3`} disabled={busy || !(parseFloat(topupRupees) > 0)}
          onClick={() => void topUp(Math.round(parseFloat(topupRupees) * 100))}>
          {busy ? 'Processing…' : `Add ${inr(Math.round((parseFloat(topupRupees) || 0) * 100))} to wallet`}
        </button>
      </Modal>

      {/* Support drawer */}
      <Drawer open={supportOpen} onClose={() => setSupportOpen(false)} title="Support Agent">
        {tx ? (
          <div className="space-y-4 text-sm leading-relaxed text-slate-300">
            <div className="flex items-center justify-between">
              <span className="tnum font-bold text-white">Transaction #{tx.transactionId}</span>
              <Pill tone={statusTone(tx.status)}>{tx.status}</Pill>
            </div>
            <p>{tx.failureReason ?? 'Payment did not complete.'}</p>
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] p-4 text-emerald-100">
              Hold of <span className="tnum font-bold">{inr(tx.amountPaise + tx.commissionPaise)}</span> released in full.
              No commission was charged. Zero loss.
            </div>
            <div className="flex flex-col gap-2">
              <button className={btnCls} disabled={busy} onClick={() => void autoResolve('RETRY')}>1-click retry with next-best card</button>
              <button className={ghostCls} disabled={busy} onClick={() => void autoResolve('REFUND')}>Confirm refund to wallet</button>
            </div>
            {support && <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">{support}</p>}
            <div>
              <p className={labelCls}>Your tickets</p>
              <div className="mt-2"><TicketTable tickets={tickets} /></div>
            </div>
          </div>
        ) : <p className="text-sm text-slate-400">No transaction selected.</p>}
      </Drawer>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Admin / support dashboard                                           */
/* ------------------------------------------------------------------ */
const CHART_TOOLTIP = {
  contentStyle: {
    background: '#0b1120', border: '1px solid rgba(255,255,255,.12)',
    borderRadius: 12, color: '#e2e8f0', fontSize: 13,
  },
  labelStyle: { color: '#94a3b8' },
} as const;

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
  const [addBankOpen, setAddBankOpen] = useState(false);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const [tab, setTab] = useState<'overview' | 'banks' | 'cards' | 'ledger' | 'tickets'>('overview');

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

  const outcomeData = metrics ? [
    { name: 'Succeeded', value: metrics.succeededCount },
    { name: 'Failed', value: metrics.failedCount },
  ] : [];
  const moneyData = metrics ? [
    { name: 'Volume', rupees: metrics.totalVolumePaise / 100 },
    { name: '₹5 commissions', rupees: metrics.totalCommissionPaise / 100 },
  ] : [];
  // Honest time series: derived only from ledger entries actually loaded below.
  const ledgerSeries = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const e of ledger) {
      const day = new Date(e.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      byDay.set(day, (byDay.get(day) ?? 0) + e.amountPaise / 100);
    }
    return [...byDay.entries()].map(([day, rupees]) => ({ day, rupees }));
  }, [ledger]);

  const kpis = metrics ? [
    { label: 'Total volume', node: <CountUp paise={metrics.totalVolumePaise} />, sub: 'succeeded orders' },
    { label: '₹5 commissions earned', node: <CountUp paise={metrics.totalCommissionPaise} />, sub: `${metrics.succeededCount} × ₹5 flat fee`, mint: true },
    { label: 'Success rate', node: <span className="tnum">{metrics.successRatePercent}%</span>, sub: `${metrics.succeededCount} ok · ${metrics.failedCount} failed` },
    { label: 'Active holds', node: <span className="tnum">{metrics.activeHolds}</span>, sub: `${metrics.stuckOrFailedCount} stuck / failed` },
    { label: 'Open tickets', node: <span className="tnum">{metrics.openTickets}</span>, sub: 'support queue' },
  ] : [];

  const tabs = isAdmin
    ? ([['overview', 'Overview'], ['banks', 'Banks'], ['cards', 'Card offers'], ['ledger', 'Ledger audit'], ['tickets', 'Tickets']] as const)
    : ([['overview', 'Overview'], ['tickets', 'Tickets']] as const);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white">{isAdmin ? 'Admin dashboard' : 'Support dashboard'}</h2>
          <p className="mt-0.5 text-sm text-slate-400">Ledger, holds, commissions and the support queue — live from the sandbox backend.</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && <button className={mintBtnCls} onClick={() => setTopupOpen(true)}>+ Wallet top-up</button>}
          <button className={ghostCls} onClick={() => void refresh()}>Refresh</button>
        </div>
      </div>

      {error && <p className="rounded-2xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

      <nav className="scroll-thin flex gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5" aria-label="Admin sections">
        {tabs.map(([value, label]) => (
          <button key={value} onClick={() => setTab(value)}
            className={`relative shrink-0 rounded-xl px-4 py-2 text-sm font-bold transition ${tab === value ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}>
            {tab === value && (
              <motion.span layoutId="admin-tab" className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500"
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} />
            )}
            <span className="relative">{label}</span>
          </button>
        ))}
      </nav>

      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="space-y-5">

          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                {kpis.map((k, i) => (
                  <motion.div key={k.label} variants={fadeUp} initial="hidden" animate="show" custom={i} className="glass rounded-3xl p-5">
                    <p className={labelCls}>{k.label}</p>
                    <p className={`mt-2 text-[26px] font-extrabold leading-none tracking-tight ${k.mint ? 'text-emerald-300' : 'text-white'}`}>{k.node}</p>
                    <p className="tnum mt-2 text-xs text-slate-500">{k.sub}</p>
                  </motion.div>
                ))}
                {!metrics && <p className="text-sm text-slate-400">Loading metrics…</p>}
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                <section className={panelCls}>
                  <h3 className="font-extrabold text-white">Success vs failure</h3>
                  <p className="mt-0.5 text-xs text-slate-500">All-time aggregate from the metrics API.</p>
                  <div className="relative mt-2 h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={outcomeData} dataKey="value" nameKey="name" innerRadius={68} outerRadius={96}
                          paddingAngle={3} stroke="rgba(7,11,20,.9)" strokeWidth={2}>
                          <Cell fill="#34d399" /><Cell fill="#fb7185" />
                        </Pie>
                        <Tooltip {...CHART_TOOLTIP} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 grid place-items-center">
                      <div className="text-center">
                        <p className="tnum text-3xl font-extrabold text-white">{metrics?.successRatePercent ?? 0}%</p>
                        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">success</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-center gap-5 text-[13px] text-slate-300">
                    <span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />Succeeded <strong className="tnum">{metrics?.succeededCount ?? 0}</strong></span>
                    <span><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-rose-400" />Failed <strong className="tnum">{metrics?.failedCount ?? 0}</strong></span>
                  </div>
                </section>

                <section className={panelCls}>
                  <h3 className="font-extrabold text-white">Volume &amp; ₹5 commissions</h3>
                  <p className="mt-0.5 text-xs text-slate-500">All-time aggregate (₹) from the metrics API — no invented time series.</p>
                  <div className="mt-2 h-[268px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={moneyData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false} />
                        <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false}
                          tickFormatter={(v: number) => `₹${v.toLocaleString('en-IN')}`} width={72} />
                        <Tooltip {...CHART_TOOLTIP} formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Amount']} cursor={{ fill: 'rgba(255,255,255,.05)' }} />
                        <Bar dataKey="rupees" radius={[10, 10, 0, 0]} maxBarSize={90}>
                          <Cell fill="#818cf8" /><Cell fill="#34d399" />
                          <LabelList dataKey="rupees" position="top" fill="#e2e8f0" fontSize={13} fontWeight={700}
                            formatter={(v: unknown) => `₹${Number(v).toLocaleString('en-IN')}`} />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              <section className={panelCls}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-white">Ledger activity over time</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {ledger.length > 0
                        ? `Derived from ${ledger.length} loaded ledger entries for ${ledgerEmail} (absolute ₹ per day).`
                        : 'Load a user ledger in the Ledger audit tab to chart real entry activity.'}
                    </p>
                  </div>
                  {isAdmin && <button className={ghostCls} onClick={() => setTab('ledger')}>Open ledger audit</button>}
                </div>
                {ledgerSeries.length > 0 ? (
                  <div className="mt-3 h-[220px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={ledgerSeries} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="ledgerFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#34d399" stopOpacity={0.45} />
                            <stop offset="100%" stopColor="#34d399" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false} />
                        <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false}
                          tickFormatter={(v: number) => `₹${v.toLocaleString('en-IN')}`} width={72} />
                        <Tooltip {...CHART_TOOLTIP} formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Ledger ₹']} />
                        <Area type="monotone" dataKey="rupees" stroke="#34d399" strokeWidth={2.5} fill="url(#ledgerFill)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="mt-4 rounded-2xl border border-dashed border-white/12 px-4 py-10 text-center text-sm text-slate-500">
                    No ledger loaded yet — the metrics API exposes aggregates only, so this chart waits for real entries.
                  </p>
                )}
              </section>
            </>
          )}

          {tab === 'banks' && isAdmin && (
            <section className={panelCls}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-white">Banks</h3>
                <button className={btnCls} onClick={() => setAddBankOpen(true)}>+ Add bank</button>
              </div>
              <ul className="space-y-2.5">
                {banks.map((b, i) => (
                  <motion.li key={b.id} variants={fadeUp} initial="hidden" animate="show" custom={i}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${bankGradient(b.name)} text-sm font-black text-white`}>
                        {b.code.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <p className="font-bold text-white">{b.name} <span className="tnum text-xs font-medium text-slate-500">({b.code})</span></p>
                        <p className="text-xs text-slate-500">{cards.filter((c) => c.bankId === b.id).length} card offers</p>
                      </div>
                      {b.maintenanceMode && <Pill tone="rose">Maintenance</Pill>}
                      {!b.active && <Pill tone="slate">Inactive</Pill>}
                      {b.active && !b.maintenanceMode && <Pill tone="mint">● Healthy</Pill>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button className={ghostCls} onClick={() => void act(() => api(`/api/v1/admin/banks/${b.id}`, {
                        method: 'PUT', body: JSON.stringify({ name: b.name, code: b.code, maintenanceMode: !b.maintenanceMode, active: b.active }),
                      }, auth, onAuth))}>{b.maintenanceMode ? 'End maintenance' : 'Maintenance mode'}</button>
                      <button className={ghostCls} onClick={() => void act(() => api(`/api/v1/admin/banks/${b.id}`, {
                        method: 'PUT', body: JSON.stringify({ name: b.name, code: b.code, maintenanceMode: b.maintenanceMode, active: !b.active }),
                      }, auth, onAuth))}>{b.active ? 'Deactivate' : 'Activate'}</button>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </section>
          )}

          {tab === 'cards' && isAdmin && (
            <section className={panelCls}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold text-white">Card offers</h3>
                  <p className="text-xs text-slate-500">Tokenized / masked only — never a raw PAN or CVV.</p>
                </div>
                <button className={btnCls} onClick={() => setAddCardOpen(true)}>+ Add card offer</button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {cards.map((c, i) => (
                  <div key={c.id} className="space-y-2">
                    <BankCardVisual offer={c} index={i} selected={false} />
                    <button className={`${ghostCls} w-full`} onClick={() => void act(() => api(`/api/v1/admin/cards/${c.id}`, {
                      method: 'PUT',
                      body: JSON.stringify({
                        bankId: c.bankId, displayName: c.displayName, tokenId: c.tokenId, maskedPan: c.maskedPan,
                        network: c.network, cardType: c.cardType, discountBasisPoints: c.discountBasisPoints,
                        maxDiscountPaise: c.maxDiscountPaise, minAmountPaise: c.minAmountPaise,
                        maxAmountPaise: c.maxAmountPaise, dailyLimitPaise: c.dailyLimitPaise,
                        monthlyLimitPaise: c.monthlyLimitPaise, merchants: c.merchants, active: !c.active,
                      }),
                    }, auth, onAuth))}>{c.active ? 'Deactivate offer' : 'Activate offer'}</button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'ledger' && isAdmin && (
            <section className={panelCls}>
              <h3 className="text-lg font-extrabold text-white">Double-entry ledger audit</h3>
              <p className="mt-0.5 text-xs text-slate-500">Every hold, settle, release and commission as balanced entries. Loading entries also feeds the Overview activity chart.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <input className={`${inputCls} max-w-[300px]`} placeholder="Ledger for email" value={ledgerEmail}
                  onChange={(e) => setLedgerEmail(e.target.value)} />
                <button className={btnCls} onClick={() => void act(async () =>
                  setLedger(await api<LedgerEntry[]>(`/api/v1/admin/wallet/ledger?email=${encodeURIComponent(ledgerEmail)}`, {}, auth, onAuth)))}>
                  Inspect ledger
                </button>
                <button className={ghostCls} onClick={() => setTopupOpen(true)}>Wallet top-up</button>
              </div>
              <div className="mt-4">
                {ledger.length > 0
                  ? <LedgerTable entries={ledger} searchable />
                  : <p className="rounded-2xl border border-dashed border-white/12 px-4 py-10 text-center text-sm text-slate-500">Inspect a ledger to see its entries here.</p>}
              </div>
            </section>
          )}

          {tab === 'tickets' && (
            <section className={panelCls}>
              <h3 className="mb-4 text-lg font-extrabold text-white">Support ticket queue</h3>
              {tickets.length === 0
                ? <p className="rounded-2xl border border-dashed border-white/12 px-4 py-10 text-center text-sm text-slate-500">No tickets in the queue.</p>
                : <TicketTable tickets={tickets} showUser />}
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Add bank drawer */}
      <Drawer open={addBankOpen} onClose={() => setAddBankOpen(false)} title="Add bank">
        <div className="space-y-3">
          <div><label className={labelCls}>Bank name</label>
            <input className={`${inputCls} mt-1.5`} placeholder="e.g. Showcase Bank" value={bankForm.name}
              onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })} /></div>
          <div><label className={labelCls}>Code</label>
            <input className={`${inputCls} mt-1.5`} placeholder="e.g. SHOWCASE" value={bankForm.code}
              onChange={(e) => setBankForm({ ...bankForm, code: e.target.value })} /></div>
          <button className={`${btnCls} w-full py-3`} disabled={!bankForm.name || !bankForm.code}
            onClick={() => void act(async () => {
              await api('/api/v1/admin/banks', {
                method: 'POST', body: JSON.stringify({ name: bankForm.name, code: bankForm.code, maintenanceMode: false, active: true }),
              }, auth, onAuth);
              setAddBankOpen(false); setBankForm({ name: '', code: '' });
            })}>Add bank</button>
        </div>
      </Drawer>

      {/* Add card drawer */}
      <Drawer open={addCardOpen} onClose={() => setAddCardOpen(false)} title="Add card offer">
        <div className="space-y-3">
          <p className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-[13px] leading-relaxed text-amber-100">
            Tokenized reference + masked number only. Never enter a raw PAN or CVV.
          </p>
          <div><label className={labelCls}>Bank</label>
            <select className={`${selectCls} mt-1.5`} value={cardForm.bankId} onChange={(e) => setCardForm({ ...cardForm, bankId: e.target.value })}>
              <option value="">Select bank</option>
              {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></div>
          {([
            ['displayName', 'Display name', 'e.g. Showcase Rewards Visa'],
            ['tokenId', 'Token ID', 'tok_…'],
            ['maskedPan', 'Masked number', '****-****-****-1234'],
            ['merchants', 'Merchants', 'AMAZON,FLIPKART'],
          ] as const).map(([key, label, ph]) => (
            <div key={key}><label className={labelCls}>{label}</label>
              <input className={`${inputCls} mt-1.5`} placeholder={ph} value={cardForm[key]}
                onChange={(e) => setCardForm({ ...cardForm, [key]: e.target.value })} /></div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelCls}>Network</label>
              <select className={`${selectCls} mt-1.5`} value={cardForm.network} onChange={(e) => setCardForm({ ...cardForm, network: e.target.value })}>
                <option>VISA</option><option>MASTERCARD</option><option>RUPAY</option><option>AMEX</option>
              </select></div>
            <div><label className={labelCls}>Type</label>
              <select className={`${selectCls} mt-1.5`} value={cardForm.cardType} onChange={(e) => setCardForm({ ...cardForm, cardType: e.target.value })}>
                <option>CREDIT</option><option>DEBIT</option>
              </select></div>
            {([
              ['discountPercent', 'Discount %'], ['maxDiscountRupees', 'Max discount ₹'],
              ['minRupees', 'Min order ₹'], ['maxRupees', 'Max order ₹'],
              ['dailyRupees', 'Daily limit ₹'], ['monthlyRupees', 'Monthly limit ₹'],
            ] as const).map(([key, label]) => (
              <div key={key}><label className={labelCls}>{label}</label>
                <input className={`${inputCls} mt-1.5`} inputMode="decimal" value={cardForm[key]}
                  onChange={(e) => setCardForm({ ...cardForm, [key]: e.target.value })} /></div>
            ))}
          </div>
          <button className={`${btnCls} w-full py-3`} disabled={!cardForm.bankId || !cardForm.displayName || !cardForm.tokenId}
            onClick={() => void act(async () => {
              await api('/api/v1/admin/cards', {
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
                  merchants: cardForm.merchants.split(',').map((m) => m.trim().toUpperCase()).filter(Boolean),
                  active: true,
                }),
              }, auth, onAuth);
              setAddCardOpen(false);
            })}>Add card offer</button>
        </div>
      </Drawer>

      {/* Admin top-up modal */}
      <Modal open={topupOpen} onClose={() => setTopupOpen(false)} title="Wallet top-up">
        <div className="space-y-3">
          <div><label className={labelCls}>User email</label>
            <input className={`${inputCls} mt-1.5`} placeholder="user@cardpool.local" value={topupForm.email}
              onChange={(e) => setTopupForm({ ...topupForm, email: e.target.value })} /></div>
          <div><label className={labelCls}>Amount (₹)</label>
            <input className={`${inputCls} mt-1.5`} inputMode="decimal" placeholder="1000" value={topupForm.rupees}
              onChange={(e) => setTopupForm({ ...topupForm, rupees: e.target.value })} /></div>
          <button className={`${mintBtnCls} w-full py-3`} disabled={!topupForm.email || !(parseFloat(topupForm.rupees) > 0)}
            onClick={() => void act(async () => {
              await api('/api/v1/admin/wallet/topup', {
                method: 'POST',
                body: JSON.stringify({ email: topupForm.email, amountPaise: Math.round(parseFloat(topupForm.rupees) * 100), reason: 'Admin dashboard top-up' }),
              }, auth, onAuth);
              setTopupOpen(false);
            })}>Top up wallet</button>
        </div>
      </Modal>
    </div>
  );
}
