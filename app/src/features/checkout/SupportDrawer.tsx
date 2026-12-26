import { formatInr } from '../../lib/money';
import type { Ticket, Tx } from '../../types/domain';
import { Drawer } from '../../components/ui/Drawer';
import { Pill, statusTone } from '../../components/ui/Pill';
import { btnCls, ghostCls, labelCls } from '../../components/ui/styles';
import { TicketTable } from '../../components/domain/TicketTable';

export interface SupportDrawerProps {
  open: boolean;
  tx: Tx | null;
  tickets: Ticket[];
  supportMessage: string;
  busy: boolean;
  onClose: () => void;
  onAutoResolve: (action: 'RETRY' | 'REFUND') => void;
}

export function SupportDrawer({
  open,
  tx,
  tickets,
  supportMessage: support,
  busy,
  onClose,
  onAutoResolve,
}: SupportDrawerProps) {
  return (
    <Drawer open={open} onClose={onClose} title="Support Agent">
      {tx ? (
        <div className="space-y-4 text-sm leading-relaxed text-slate-300">
          <div className="flex items-center justify-between">
            <span className="tnum font-bold text-white">Transaction #{tx.transactionId}</span>
            <Pill tone={statusTone(tx.status)}>{tx.status}</Pill>
          </div>
          <p>{tx.failureReason ?? 'Payment did not complete.'}</p>
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.08] p-4 text-emerald-100">
            Hold of <span className="tnum font-bold">{formatInr(tx.amountPaise + tx.commissionPaise)}</span>{' '}
            released in full. No commission was charged. Zero loss.
          </div>
          <div className="flex flex-col gap-2">
            <button className={btnCls} disabled={busy} onClick={() => onAutoResolve('RETRY')}>
              1-click retry with next-best card
            </button>
            <button className={ghostCls} disabled={busy} onClick={() => onAutoResolve('REFUND')}>
              Confirm refund to wallet
            </button>
          </div>
          {support && <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">{support}</p>}
          <div>
            <p className={labelCls}>Your tickets</p>
            <div className="mt-2">
              <TicketTable tickets={tickets} />
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-400">No transaction selected.</p>
      )}
    </Drawer>
  );
}
