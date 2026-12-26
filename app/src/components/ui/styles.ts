/** Shared design-token class strings (single source of truth for surfaces/controls). */
export const inputCls =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 ' +
  'outline-none transition focus:border-indigo-400/60 focus:bg-white/[0.06] focus:ring-2 focus:ring-indigo-500/30 tnum';
export const selectCls = `${inputCls} appearance-none [&>option]:bg-ink`;
export const btnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2.5 text-sm font-semibold text-white ' +
  'shadow-[0_10px_28px_-10px_rgba(99,102,241,.8)] transition hover:brightness-110 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none';
export const mintBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-sm font-semibold text-white ' +
  'shadow-[0_10px_28px_-10px_rgba(16,185,129,.8)] transition hover:brightness-110 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none';
export const ghostCls =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-sm font-medium text-slate-200 ' +
  'transition hover:bg-white/[0.09] active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40';
export const panelCls = 'glass rounded-3xl p-5 sm:p-6';
export const labelCls = 'text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400';

export const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { delay: Math.min(i, 8) * 0.06, duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
  }),
};
