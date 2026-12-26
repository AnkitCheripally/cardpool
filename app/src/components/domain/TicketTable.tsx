import { Fragment, useState } from 'react';
import type { Ticket } from '../../types/domain';
import { formatDateTime } from '../../lib/dates';
import { inputCls, selectCls } from '../ui/styles';
import { Pill, statusTone } from '../ui/Pill';

export function TicketTable({ tickets, showUser }: { tickets: Ticket[]; showUser?: boolean }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const rows = tickets.filter(
    (t) =>
      (!status || t.status === status) &&
      (!q || `${t.id} ${t.category} ${t.summary}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <input
          className={`${inputCls} max-w-xs`}
          placeholder="Search tickets…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className={`${selectCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option>OPEN</option>
          <option>IN_PROGRESS</option>
          <option>RESOLVED</option>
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
                  <td className="px-3.5 py-2.5">
                    <Pill tone={statusTone(t.status)}>{t.status}</Pill>
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-300">{t.category}</td>
                  <td className="max-w-[320px] truncate px-3.5 py-2.5 text-slate-300">{t.summary}</td>
                  <td className="px-2 py-2.5">
                    <button
                      className="rounded-lg px-2 py-1 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
                      onClick={() => setOpenId(openId === t.id ? null : t.id)}
                      aria-label="Toggle details"
                    >
                      {openId === t.id ? '▴' : '▾'}
                    </button>
                  </td>
                </tr>
                {openId === t.id && (
                  <tr key={`${t.id}-d`} className="border-t border-white/[0.05] bg-white/[0.02]">
                    <td colSpan={5} className="tnum px-3.5 py-2.5 text-xs leading-relaxed text-slate-400">
                      {showUser && <>User #{t.userId} · </>}Transaction {t.transactionId ?? '—'} ·{' '}
                      {formatDateTime(t.createdAt)}
                      <br />
                      {t.summary}
                      {t.resolution && (
                        <>
                          <br />
                          <span className="text-emerald-300">{t.resolution}</span>
                        </>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3.5 py-6 text-center text-sm text-slate-500">
                  No tickets match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
