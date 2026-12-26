import { AnimatePresence, motion } from 'framer-motion';
import { formatInr, paiseToRupeeInput } from '../../lib/money';
import { labelCls } from '../ui/styles';

export interface AmountInputProps {
  /** Raw rupee text as typed (e.g. "2500", "99.50"). */
  value: string;
  onChange: (value: string) => void;
  amountPaise: number;
  error: string;
  limitsHint?: string | undefined;
}

const FILL_CHIPS_RUPEES = [5_000, 10_000, 25_000] as const;
const chipCls =
  'tnum rounded-full border px-3.5 py-1.5 text-[13px] font-bold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60';

/** Manual ₹ amount entry (no slider): large tabular input, quick chips, inline validation. */
export function AmountInput({ value, onChange, amountPaise, error, limitsHint }: AmountInputProps) {
  const showError = Boolean(error) && value !== '';
  return (
    <div>
      <label className={`${labelCls} mt-5 block`} htmlFor="amount">
        Order amount
      </label>
      <div
        className={`mt-2 flex items-center gap-2 rounded-2xl border bg-white/[0.04] px-4 transition focus-within:ring-2 ${
          showError
            ? 'border-rose-400/50 focus-within:ring-rose-400/25'
            : 'border-white/10 focus-within:border-indigo-400/60 focus-within:ring-indigo-500/25'
        }`}
      >
        <span aria-hidden className="text-2xl font-extrabold text-slate-400">
          ₹
        </span>
        <input
          id="amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          aria-invalid={showError}
          aria-describedby={showError ? 'amount-error' : undefined}
          className="tnum w-full bg-transparent py-3.5 text-right text-[34px] font-extrabold leading-none tracking-tight text-white outline-none placeholder:text-slate-600"
          value={value}
          onChange={(e) => {
            const next = e.target.value.replace(/,/g, '');
            if (/^\d*(\.\d{0,2})?$/.test(next)) onChange(next);
          }}
        />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          className={`${chipCls} border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/10`}
          onClick={() => onChange(paiseToRupeeInput(amountPaise + 100_000))}
        >
          +₹1,000
        </button>
        {FILL_CHIPS_RUPEES.map((rupees) => (
          <button
            key={rupees}
            type="button"
            aria-pressed={amountPaise === rupees * 100}
            className={`${chipCls} ${
              amountPaise === rupees * 100
                ? 'border-indigo-400/60 bg-indigo-400/15 text-indigo-200'
                : 'border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/10'
            }`}
            onClick={() => onChange(String(rupees))}
          >
            {formatInr(rupees * 100)}
          </button>
        ))}
      </div>
      <AnimatePresence initial={false}>
        {showError && (
          <motion.p
            key="amt-err"
            id="amount-error"
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden text-[13px] font-medium text-rose-300"
          >
            <span className="block pt-2">{error}</span>
          </motion.p>
        )}
      </AnimatePresence>
      {limitsHint && !error && <p className="tnum mt-2 text-xs text-slate-500">{limitsHint}</p>}
    </div>
  );
}
