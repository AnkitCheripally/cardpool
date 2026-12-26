import { formatInr } from '../../lib/money';
import { Modal } from '../../components/ui/Modal';
import { labelCls, mintBtnCls } from '../../components/ui/styles';

export interface TopUpModalProps {
  open: boolean;
  rupees: string;
  busy: boolean;
  onClose: () => void;
  onRupeesChange: (value: string) => void;
  onConfirm: (paise: number) => void;
}

export function TopUpModal({
  open,
  rupees: topupRupees,
  busy,
  onClose,
  onRupeesChange,
  onConfirm,
}: TopUpModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Add money via UPI (sandbox)">
      <label className={labelCls} htmlFor="topup-amount">
        Amount
      </label>
      <div className="mt-2 flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.04] px-4 focus-within:border-emerald-400/60 focus-within:ring-2 focus-within:ring-emerald-400/25">
        <span className="text-xl font-extrabold text-slate-400">₹</span>
        <input
          id="topup-amount"
          inputMode="decimal"
          className="tnum w-full bg-transparent py-3 text-right text-3xl font-extrabold text-white outline-none"
          value={topupRupees}
          onChange={(e) => {
            const v = e.target.value.replace(/,/g, '');
            if (/^\d*(\.\d{0,2})?$/.test(v)) onRupeesChange(v);
          }}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {[500, 1000, 5000, 10000].map((v) => (
          <button
            key={v}
            className="tnum rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1.5 text-[13px] font-bold text-slate-200 transition hover:bg-white/10 active:scale-95"
            onClick={() => onRupeesChange(String(v))}
          >
            ₹{v.toLocaleString('en-IN')}
          </button>
        ))}
      </div>
      <p className="mt-4 text-[13px] leading-relaxed text-slate-400">
        Sandbox UPI: the top-up is initiated and confirmed instantly through the payment adapter. In
        production this step is a licensed aggregator / PPI partner checkout.
      </p>
      <button
        className={`${mintBtnCls} mt-5 w-full py-3`}
        disabled={busy || !(parseFloat(topupRupees) > 0)}
        onClick={() => onConfirm(Math.round(parseFloat(topupRupees) * 100))}
      >
        {busy
          ? 'Processing…'
          : `Add ${formatInr(Math.round((parseFloat(topupRupees) || 0) * 100))} to wallet`}
      </button>
    </Modal>
  );
}
