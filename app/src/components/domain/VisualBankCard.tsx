import { motion } from 'framer-motion';
import type { CardOffer } from '../../types/domain';
import { formatInr } from '../../lib/money';
import { fadeUp } from '../ui/styles';

const BANK_GRADIENTS: Array<[RegExp, string]> = [
  [/hdfc/i, 'from-[#0b2a6b] via-[#1147b8] to-[#0ea5e9]'],
  [/sbi|state bank/i, 'from-[#1e1b4b] via-[#4338ca] to-[#06b6d4]'],
  [/icici/i, 'from-[#450a0a] via-[#b91c1c] to-[#f97316]'],
  [/axis/i, 'from-[#3b0764] via-[#86198f] to-[#db2777]'],
  [/kotak/i, 'from-[#082f49] via-[#0369a1] to-[#2dd4bf]'],
  [/showcase/i, 'from-[#052e2b] via-[#0f766e] to-[#a3e635]'],
];
export function bankGradient(bankName: string) {
  for (const [re, g] of BANK_GRADIENTS) if (re.test(bankName)) return g;
  const fallbacks = [
    'from-[#111827] via-[#374151] to-[#6366f1]',
    'from-[#1c1917] via-[#44403c] to-[#d97706]',
    'from-[#0f172a] via-[#155e75] to-[#34d399]',
  ];
  let h = 0;
  for (const c of bankName) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return fallbacks[h % fallbacks.length];
}
const last4 = (masked: string) => masked.replace(/[^0-9]/g, '').slice(-4) || '••••';
const prettyMasked = (masked: string) => `•••• •••• •••• ${last4(masked)}`;

export function ChipIcon() {
  return (
    <svg width="34" height="25" viewBox="0 0 34 25" fill="none" aria-hidden>
      <rect x="1" y="1" width="32" height="23" rx="5" fill="url(#chipg)" stroke="rgba(0,0,0,.35)" />
      <path
        d="M1 8.5h10M1 16.5h10M23 8.5h10M23 16.5h10M11 1v23M23 1v23"
        stroke="rgba(0,0,0,.35)"
        strokeWidth="1.2"
      />
      <defs>
        <linearGradient id="chipg" x1="0" y1="0" x2="34" y2="25">
          <stop stopColor="#fde68a" />
          <stop offset="1" stopColor="#d97706" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function NetworkBadge({ network }: { network: string }) {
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

export function VisualBankCard({
  offer,
  selected,
  onClick,
  index,
}: {
  offer: CardOffer;
  selected: boolean;
  onClick?: () => void;
  index: number;
}) {
  const pct = offer.discountBasisPoints / 100;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      variants={fadeUp}
      custom={index}
      initial="hidden"
      animate="show"
      whileHover={{ y: -5, rotateX: 4, rotateY: -3 }}
      whileTap={{ scale: 0.985 }}
      style={{ transformPerspective: 900 }}
      className={`group relative w-full overflow-hidden rounded-3xl bg-gradient-to-br ${bankGradient(offer.bankName)} p-5 text-left text-white transition-shadow ${selected ? 'shadow-glow ring-2 ring-emerald-300/80' : 'shadow-lift ring-1 ring-white/15 hover:ring-white/35'}`}
      aria-pressed={selected}
    >
      {/* mesh glow */}
      <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-black/25 blur-3xl" />
      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75">
              {offer.bankName}
            </p>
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
        <p className="tnum mt-3 text-[17px] font-semibold tracking-[0.14em] drop-shadow">
          {prettyMasked(offer.maskedPan)}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-300 px-2.5 py-1 text-[11px] font-extrabold text-emerald-950">
            Save {formatInr(offer.estimatedDiscountPaise)}
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
            {pct.toFixed(offer.discountBasisPoints % 100 === 0 ? 0 : 2)}% off · up to{' '}
            {formatInr(offer.maxDiscountPaise)}
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
            ₹5 fee
          </span>
          {offer.bankMaintenance ? (
            <span className="rounded-full bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white">
              Bank maintenance
            </span>
          ) : (
            <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
              ● Eligible
            </span>
          )}
          {!offer.active && (
            <span className="rounded-full bg-slate-900/70 px-2.5 py-1 text-[11px] font-bold">Inactive</span>
          )}
          {selected && (
            <span className="ml-auto grid h-6 w-6 place-items-center rounded-full bg-emerald-300 text-xs font-black text-emerald-950">
              ✓
            </span>
          )}
        </div>
        <p className="tnum mt-3 text-[11px] text-white/70">
          {formatInr(offer.minAmountPaise)}–{formatInr(offer.maxAmountPaise)} per order · daily limit{' '}
          {formatInr(offer.dailyLimitPaise)} · token {offer.tokenId}
        </p>
      </div>
    </motion.button>
  );
}
