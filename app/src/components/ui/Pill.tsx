import type { ReactNode } from 'react';

export function Pill({
  tone,
  children,
}: {
  tone: 'mint' | 'indigo' | 'amber' | 'rose' | 'slate';
  children: ReactNode;
}) {
  const tones = {
    mint: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
    indigo: 'border-indigo-400/30 bg-indigo-400/10 text-indigo-300',
    amber: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
    rose: 'border-rose-400/30 bg-rose-400/10 text-rose-300',
    slate: 'border-white/10 bg-white/[0.05] text-slate-300',
  } as const;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function statusTone(status: string): 'mint' | 'indigo' | 'amber' | 'rose' | 'slate' {
  if (['SUCCEEDED', 'RESOLVED', 'ELIGIBLE', 'CREDIT'].includes(status)) return 'mint';
  if (['OTP_PENDING', 'OPEN', 'IN_PROGRESS', 'PENDING'].includes(status)) return 'amber';
  if (['FAILED', 'TIMEOUT', 'MISMATCHED', 'CANCELLED', 'REJECTED', 'DEBIT'].includes(status)) return 'rose';
  return 'slate';
}
