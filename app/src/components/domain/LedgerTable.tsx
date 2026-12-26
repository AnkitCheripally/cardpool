import { Fragment, useState } from 'react';
import type { LedgerEntry } from '../../types/domain';
import { formatInr } from '../../lib/money';
import { formatDateTime } from '../../lib/dates';
import { inputCls } from '../ui/styles';
import { Pill, statusTone } from '../ui/Pill';

export function LedgerTable({ entries, searchable }: { entries: LedgerEntry[]; searchable?: boolean }) {
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const rows = entries.filter(
    (e) =>
      !q ||
      `${e.reference} ${e.entryType} ${e.direction} ${e.bucket} ${e.description}`
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <div>
      {searchable && (
        <input
          className={`${inputCls} mb-3 max-w-xs`}
          placeholder="Search reference, type, bucket…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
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
                  <td className="px-3.5 py-2.5">
                    <Pill tone={statusTone(e.direction)}>{e.direction}</Pill>
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-400">{e.bucket}</td>
                  <td
                    className={`tnum px-3.5 py-2.5 text-right font-bold ${e.direction === 'CREDIT' ? 'text-emerald-300' : 'text-slate-100'}`}
                  >
                    {e.direction === 'CREDIT' ? '+' : '−'}
                    {formatInr(e.amountPaise)}
                  </td>
                  <td className="px-2 py-2.5">
                    <button
                      className="rounded-lg px-2 py-1 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
                      onClick={() => setOpenId(openId === e.id ? null : e.id)}
                      aria-label="Toggle details"
                    >
                      {openId === e.id ? '▴' : '▾'}
                    </button>
                  </td>
                </tr>
                {openId === e.id && (
                  <tr key={`${e.id}-d`} className="border-t border-white/[0.05] bg-white/[0.02]">
                    <td colSpan={6} className="tnum px-3.5 py-2.5 text-xs text-slate-400">
                      Wallet #{e.walletId} · {formatDateTime(e.createdAt)} · {e.description || '—'}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3.5 py-6 text-center text-sm text-slate-500">
                  No ledger entries match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
