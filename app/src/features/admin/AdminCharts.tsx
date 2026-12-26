import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LedgerEntry, Metrics } from '../../types/domain';
import { ghostCls, panelCls } from '../../components/ui/styles';

const CHART_TOOLTIP = {
  contentStyle: {
    background: '#0b1120',
    border: '1px solid rgba(255,255,255,.12)',
    borderRadius: 12,
    color: '#e2e8f0',
    fontSize: 13,
  },
  labelStyle: { color: '#94a3b8' },
} as const;

export interface AdminChartsProps {
  metrics: Metrics | null;
  ledger: LedgerEntry[];
  ledgerEmail: string;
  isAdmin: boolean;
  onOpenLedger: () => void;
}

/**
 * Admin visualizations. Metrics API exposes all-time aggregates only, so the
 * donut/bars are labelled aggregates; the area chart derives solely from
 * ledger entries actually loaded in the audit tab. No invented time series.
 * Isolated in its own module so recharts code-splits with the admin feature.
 */
export function AdminCharts({ metrics, ledger, ledgerEmail, isAdmin, onOpenLedger }: AdminChartsProps) {
  const outcomeData = metrics
    ? [
        { name: 'Succeeded', value: metrics.succeededCount },
        { name: 'Failed', value: metrics.failedCount },
      ]
    : [];
  const moneyData = metrics
    ? [
        { name: 'Volume', rupees: metrics.totalVolumePaise / 100 },
        { name: '₹5 commissions', rupees: metrics.totalCommissionPaise / 100 },
      ]
    : [];
  const ledgerSeries = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const e of ledger) {
      const day = new Date(e.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      byDay.set(day, (byDay.get(day) ?? 0) + e.amountPaise / 100);
    }
    return [...byDay.entries()].map(([day, rupees]) => ({ day, rupees }));
  }, [ledger]);

  return (
    <>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className={panelCls}>
          <h3 className="font-extrabold text-white">Success vs failure</h3>
          <p className="mt-0.5 text-xs text-slate-500">All-time aggregate from the metrics API.</p>
          <div className="relative mt-2 h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={outcomeData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={68}
                  outerRadius={96}
                  paddingAngle={3}
                  stroke="rgba(7,11,20,.9)"
                  strokeWidth={2}
                >
                  <Cell fill="#34d399" />
                  <Cell fill="#fb7185" />
                </Pie>
                <Tooltip {...CHART_TOOLTIP} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="text-center">
                <p className="tnum text-3xl font-extrabold text-white">{metrics?.successRatePercent ?? 0}%</p>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">success</p>
              </div>
            </div>
          </div>
          <div className="flex justify-center gap-5 text-[13px] text-slate-300">
            <span>
              <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
              Succeeded <strong className="tnum">{metrics?.succeededCount ?? 0}</strong>
            </span>
            <span>
              <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-rose-400" />
              Failed <strong className="tnum">{metrics?.failedCount ?? 0}</strong>
            </span>
          </div>
        </section>

        <section className={panelCls}>
          <h3 className="font-extrabold text-white">Volume &amp; ₹5 commissions</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            All-time aggregate (₹) from the metrics API — no invented time series.
          </p>
          <div className="mt-2 h-[268px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={moneyData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `₹${v.toLocaleString('en-IN')}`}
                  width={72}
                />
                <Tooltip
                  {...CHART_TOOLTIP}
                  formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Amount']}
                  cursor={{ fill: 'rgba(255,255,255,.05)' }}
                />
                <Bar dataKey="rupees" radius={[10, 10, 0, 0]} maxBarSize={90}>
                  <Cell fill="#818cf8" />
                  <Cell fill="#34d399" />
                  <LabelList
                    dataKey="rupees"
                    position="top"
                    fill="#e2e8f0"
                    fontSize={13}
                    fontWeight={700}
                    formatter={(v: unknown) => `₹${Number(v).toLocaleString('en-IN')}`}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className={panelCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-white">Ledger activity over time</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {ledger.length > 0
                ? `Derived from ${ledger.length} loaded ledger entries for ${ledgerEmail} (absolute ₹ per day).`
                : 'Load a user ledger in the Ledger audit tab to chart real entry activity.'}
            </p>
          </div>
          {isAdmin && (
            <button className={ghostCls} onClick={onOpenLedger}>
              Open ledger audit
            </button>
          )}
        </div>
        {ledgerSeries.length > 0 ? (
          <div className="mt-3 h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ledgerSeries} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="ledgerFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d399" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#34d399" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `₹${v.toLocaleString('en-IN')}`}
                  width={72}
                />
                <Tooltip
                  {...CHART_TOOLTIP}
                  formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Ledger ₹']}
                />
                <Area
                  type="monotone"
                  dataKey="rupees"
                  stroke="#34d399"
                  strokeWidth={2.5}
                  fill="url(#ledgerFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-4 rounded-2xl border border-dashed border-white/12 px-4 py-10 text-center text-sm text-slate-500">
            No ledger loaded yet — the metrics API exposes aggregates only, so this chart waits for real
            entries.
          </p>
        )}
      </section>
    </>
  );
}
