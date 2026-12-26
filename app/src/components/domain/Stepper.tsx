import { motion } from 'framer-motion';

const STEPS = ['Pick card', 'Amount & pre-check', 'Wallet / UPI & hold', 'OTP & receipt'];
export function Stepper({ step }: { step: number }) {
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
                  state === 'done'
                    ? 'bg-emerald-400 text-emerald-950'
                    : state === 'current'
                      ? 'bg-indigo-500 text-white shadow-[0_0_0_4px_rgba(99,102,241,.25)]'
                      : 'border border-white/15 bg-white/[0.04] text-slate-400'
                }`}
              >
                {state === 'done' ? '✓' : n}
              </motion.span>
              <span
                className={`hidden truncate text-xs font-semibold md:block ${state === 'todo' ? 'text-slate-500' : 'text-slate-100'}`}
              >
                {label}
              </span>
              {n < STEPS.length && <span className="h-px flex-1 bg-white/10" />}
            </div>
          );
        })}
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400"
          animate={{ width: `${(step / STEPS.length) * 100}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <p className="mt-2 text-xs font-semibold text-slate-300 md:hidden">
        Step {step} of 4 — {STEPS[step - 1]}
      </p>
    </div>
  );
}
