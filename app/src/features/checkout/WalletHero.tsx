import { motion } from 'framer-motion';
import { formatInr } from '../../lib/money';
import type { WalletBalance } from '../../types/domain';
import { CountUp } from '../../components/ui/CountUp';
import { fadeUp } from '../../components/ui/styles';

export interface WalletHeroProps {
  balance: WalletBalance | null;
  bestSavingPaise: number;
  busy: boolean;
  onAddMoney: () => void;
}

export function WalletHero({ balance, bestSavingPaise: bestSaving, busy, onAddMoney }: WalletHeroProps) {
  return (
    <motion.section
      variants={fadeUp}
      initial="hidden"
      animate="show"
      custom={0}
      className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-violet-600 to-[#0b1120] p-6 shadow-lift ring-1 ring-white/15 sm:p-7"
    >
      <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-emerald-400/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-indigo-300/20 blur-3xl" />
      <div className="relative flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-200">
            Wallet balance · sandbox ledger
          </p>
          <p className="mt-2 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {balance ? <CountUp paise={balance.availablePaise} /> : '…'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
              On hold <span className="tnum font-bold">{balance ? formatInr(balance.heldPaise) : '…'}</span>
            </span>
            <span className="rounded-full bg-emerald-300/90 px-3 py-1 text-xs font-bold text-emerald-950">
              Best saving on this order <span className="tnum">{formatInr(bestSaving)}</span>
            </span>
          </div>
        </div>
        <button
          className="rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-indigo-700 shadow-lift transition hover:bg-indigo-50 active:scale-[.98] disabled:opacity-50"
          disabled={busy}
          onClick={onAddMoney}
        >
          + Add money via UPI
        </button>
      </div>
    </motion.section>
  );
}
