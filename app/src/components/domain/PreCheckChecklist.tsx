import { AnimatePresence, motion } from 'framer-motion';
import type { PreCheck } from '../../types/domain';
import { labelCls } from '../ui/styles';

export interface PreCheckRule {
  label: string;
  ok: boolean;
}
export interface PreCheckChecklistProps {
  cardName: string;
  rules: PreCheckRule[];
  precheck: PreCheck | null;
  busy: boolean;
}

/** Animated eligibility checklist; verdict text comes verbatim from the backend pre-check. */
export function PreCheckChecklist({ cardName, rules, precheck, busy }: PreCheckChecklistProps) {
  return (
    <AnimatePresence initial={false}>
      <motion.div
        key="precheck"
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        className="overflow-hidden"
      >
        <div className="mt-5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
          <div className="flex items-center justify-between">
            <p className={labelCls}>Pre-check · {cardName}</p>
            {busy && (
              <span
                aria-label="Checking"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-emerald-300"
              />
            )}
          </div>
          <ul className="mt-3 space-y-2">
            {rules.map((rule, i) => (
              <motion.li
                key={rule.label}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.12 * i, duration: 0.3 }}
                className="flex items-center gap-2.5 text-sm"
              >
                <span
                  aria-hidden
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-black ${
                    rule.ok ? 'bg-emerald-400/20 text-emerald-300' : 'bg-rose-400/20 text-rose-300'
                  }`}
                >
                  {rule.ok ? '✓' : '✕'}
                </span>
                <span className={rule.ok ? 'text-slate-200' : 'text-rose-200'}>{rule.label}</span>
              </motion.li>
            ))}
          </ul>
          {precheck ? (
            <p
              className={`mt-3 rounded-xl px-3 py-2 text-[13px] leading-relaxed ${
                precheck.status === 'ELIGIBLE'
                  ? 'bg-emerald-400/10 text-emerald-200'
                  : 'bg-rose-400/10 text-rose-200'
              }`}
            >
              <strong>{precheck.status}</strong> ({precheck.code}) — {precheck.message}
              {precheck.suggestedCardId ? ` Suggested alternative card #${precheck.suggestedCardId}.` : ''}
            </p>
          ) : (
            <p className="mt-3 text-[13px] text-slate-400">Scanning eligibility…</p>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
