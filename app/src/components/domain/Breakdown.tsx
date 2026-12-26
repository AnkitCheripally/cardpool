import { computeBreakdown, formatInr } from '../../lib/money';

export interface BreakdownProps {
  amountPaise: number;
  discountPaise: number;
  feePaise: number;
}

/** Live savings & cost breakdown beside the amount input. */
export function Breakdown({ amountPaise, discountPaise, feePaise }: BreakdownProps) {
  const b = computeBreakdown(amountPaise, discountPaise, feePaise);
  return (
    <div
      className="mt-5 space-y-2 rounded-2xl border border-white/[0.08] bg-black/25 p-4 text-sm"
      aria-live="polite"
    >
      <div className="flex justify-between">
        <span className="text-slate-400">Order amount</span>
        <span className="tnum font-semibold text-slate-100">{formatInr(b.amountPaise)}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-400">Estimated card discount</span>
        <span className="tnum font-semibold text-emerald-300">−{formatInr(b.discountPaise)}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-slate-400">CardPool platform fee</span>
        <span className="tnum font-semibold text-slate-100">+₹5.00</span>
      </div>
      <div className="border-t border-dashed border-white/10 pt-2.5">
        <div className="flex items-baseline justify-between">
          <span className="font-bold text-white">Net payable / total hold</span>
          <span className="tnum text-xl font-extrabold text-white">{formatInr(b.netPayablePaise)}</span>
        </div>
        <p className="tnum mt-1 text-right text-xs text-emerald-300">
          You save {formatInr(Math.max(0, b.netSavingPaise))} after the ₹5 fee
        </p>
      </div>
    </div>
  );
}
