import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { adminApi, supportApi } from '../../api/endpoints';
import type { Bank, CardOffer, LedgerEntry, Metrics, Role, Ticket } from '../../types/domain';
import { CountUp } from '../../components/ui/CountUp';
import { Drawer } from '../../components/ui/Drawer';
import { ErrorBanner } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import {
  btnCls,
  fadeUp,
  ghostCls,
  inputCls,
  labelCls,
  mintBtnCls,
  panelCls,
  selectCls,
} from '../../components/ui/styles';
import { LedgerTable } from '../../components/domain/LedgerTable';
import { TicketTable } from '../../components/domain/TicketTable';
import { Pill } from '../../components/ui/Pill';
import { VisualBankCard, bankGradient } from '../../components/domain/VisualBankCard';
import { AdminCharts } from './AdminCharts';

export function AdminDashboard({ role }: { role: Role }) {
  const isAdmin = role === 'ADMIN';
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [cards, setCards] = useState<CardOffer[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [error, setError] = useState('');
  const [bankForm, setBankForm] = useState({ name: '', code: '' });
  const [cardForm, setCardForm] = useState({
    bankId: '',
    displayName: '',
    tokenId: '',
    maskedPan: '****-****-****-1234',
    network: 'VISA',
    cardType: 'CREDIT',
    discountPercent: '10',
    maxDiscountRupees: '500',
    minRupees: '100',
    maxRupees: '50000',
    dailyRupees: '20000',
    monthlyRupees: '100000',
    merchants: 'AMAZON,FLIPKART',
  });
  const [topupForm, setTopupForm] = useState({ email: 'user@cardpool.local', rupees: '1000' });
  const [ledgerEmail, setLedgerEmail] = useState('user@cardpool.local');
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [addBankOpen, setAddBankOpen] = useState(false);
  const [addCardOpen, setAddCardOpen] = useState(false);
  const [topupOpen, setTopupOpen] = useState(false);
  const [tab, setTab] = useState<'overview' | 'banks' | 'cards' | 'ledger' | 'tickets'>('overview');

  const refresh = useCallback(async () => {
    try {
      setMetrics(await adminApi.metrics());
      setTickets(await supportApi.tickets());
      if (isAdmin) {
        setBanks(await adminApi.banks());
        setCards(await adminApi.cards());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load admin data');
    }
  }, [isAdmin]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function act(fn: () => Promise<unknown>) {
    setError('');
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    }
  }

  const kpis = metrics
    ? [
        {
          label: 'Total volume',
          node: <CountUp paise={metrics.totalVolumePaise} />,
          sub: 'succeeded orders',
        },
        {
          label: '₹5 commissions earned',
          node: <CountUp paise={metrics.totalCommissionPaise} />,
          sub: `${metrics.succeededCount} × ₹5 flat fee`,
          mint: true,
        },
        {
          label: 'Success rate',
          node: <span className="tnum">{metrics.successRatePercent}%</span>,
          sub: `${metrics.succeededCount} ok · ${metrics.failedCount} failed`,
        },
        {
          label: 'Active holds',
          node: <span className="tnum">{metrics.activeHolds}</span>,
          sub: `${metrics.stuckOrFailedCount} stuck / failed`,
        },
        {
          label: 'Open tickets',
          node: <span className="tnum">{metrics.openTickets}</span>,
          sub: 'support queue',
        },
      ]
    : [];

  const tabs = isAdmin
    ? ([
        ['overview', 'Overview'],
        ['banks', 'Banks'],
        ['cards', 'Card offers'],
        ['ledger', 'Ledger audit'],
        ['tickets', 'Tickets'],
      ] as const)
    : ([
        ['overview', 'Overview'],
        ['tickets', 'Tickets'],
      ] as const);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white">
            {isAdmin ? 'Admin dashboard' : 'Support dashboard'}
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Ledger, holds, commissions and the support queue — live from the sandbox backend.
          </p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <button className={mintBtnCls} onClick={() => setTopupOpen(true)}>
              + Wallet top-up
            </button>
          )}
          <button className={ghostCls} onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <nav
        className="scroll-thin flex gap-1.5 overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.03] p-1.5"
        aria-label="Admin sections"
      >
        {tabs.map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={`relative shrink-0 rounded-xl px-4 py-2 text-sm font-bold transition ${tab === value ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {tab === value && (
              <motion.span
                layoutId="admin-tab"
                className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500"
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
            <span className="relative">{label}</span>
          </button>
        ))}
      </nav>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5"
        >
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                {kpis.map((k, i) => (
                  <motion.div
                    key={k.label}
                    variants={fadeUp}
                    initial="hidden"
                    animate="show"
                    custom={i}
                    className="glass rounded-3xl p-5"
                  >
                    <p className={labelCls}>{k.label}</p>
                    <p
                      className={`mt-2 text-[26px] font-extrabold leading-none tracking-tight ${k.mint ? 'text-emerald-300' : 'text-white'}`}
                    >
                      {k.node}
                    </p>
                    <p className="tnum mt-2 text-xs text-slate-500">{k.sub}</p>
                  </motion.div>
                ))}
                {!metrics && <p className="text-sm text-slate-400">Loading metrics…</p>}
              </div>

              <AdminCharts
                metrics={metrics}
                ledger={ledger}
                ledgerEmail={ledgerEmail}
                isAdmin={isAdmin}
                onOpenLedger={() => setTab('ledger')}
              />
            </>
          )}

          {tab === 'banks' && isAdmin && (
            <section className={panelCls}>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-white">Banks</h3>
                <button className={btnCls} onClick={() => setAddBankOpen(true)}>
                  + Add bank
                </button>
              </div>
              <ul className="space-y-2.5">
                {banks.map((b, i) => (
                  <motion.li
                    key={b.id}
                    variants={fadeUp}
                    initial="hidden"
                    animate="show"
                    custom={i}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${bankGradient(b.name)} text-sm font-black text-white`}
                      >
                        {b.code.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <p className="font-bold text-white">
                          {b.name} <span className="tnum text-xs font-medium text-slate-500">({b.code})</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {cards.filter((c) => c.bankId === b.id).length} card offers
                        </p>
                      </div>
                      {b.maintenanceMode && <Pill tone="rose">Maintenance</Pill>}
                      {!b.active && <Pill tone="slate">Inactive</Pill>}
                      {b.active && !b.maintenanceMode && <Pill tone="mint">● Healthy</Pill>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        className={ghostCls}
                        onClick={() =>
                          void act(() =>
                            adminApi.updateBank(b.id, {
                              name: b.name,
                              code: b.code,
                              maintenanceMode: !b.maintenanceMode,
                              active: b.active,
                            }),
                          )
                        }
                      >
                        {b.maintenanceMode ? 'End maintenance' : 'Maintenance mode'}
                      </button>
                      <button
                        className={ghostCls}
                        onClick={() =>
                          void act(() =>
                            adminApi.updateBank(b.id, {
                              name: b.name,
                              code: b.code,
                              maintenanceMode: b.maintenanceMode,
                              active: !b.active,
                            }),
                          )
                        }
                      >
                        {b.active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </section>
          )}

          {tab === 'cards' && isAdmin && (
            <section className={panelCls}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold text-white">Card offers</h3>
                  <p className="text-xs text-slate-500">Tokenized / masked only — never a raw PAN or CVV.</p>
                </div>
                <button className={btnCls} onClick={() => setAddCardOpen(true)}>
                  + Add card offer
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {cards.map((c, i) => (
                  <div key={c.id} className="space-y-2">
                    <VisualBankCard offer={c} index={i} selected={false} />
                    <button
                      className={`${ghostCls} w-full`}
                      onClick={() =>
                        void act(() =>
                          adminApi.updateCard(c.id, {
                            bankId: c.bankId,
                            displayName: c.displayName,
                            tokenId: c.tokenId,
                            maskedPan: c.maskedPan,
                            network: c.network,
                            cardType: c.cardType,
                            discountBasisPoints: c.discountBasisPoints,
                            maxDiscountPaise: c.maxDiscountPaise,
                            minAmountPaise: c.minAmountPaise,
                            maxAmountPaise: c.maxAmountPaise,
                            dailyLimitPaise: c.dailyLimitPaise,
                            monthlyLimitPaise: c.monthlyLimitPaise,
                            merchants: c.merchants,
                            active: !c.active,
                          }),
                        )
                      }
                    >
                      {c.active ? 'Deactivate offer' : 'Activate offer'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {tab === 'ledger' && isAdmin && (
            <section className={panelCls}>
              <h3 className="text-lg font-extrabold text-white">Double-entry ledger audit</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Every hold, settle, release and commission as balanced entries. Loading entries also feeds the
                Overview activity chart.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <input
                  className={`${inputCls} max-w-[300px]`}
                  placeholder="Ledger for email"
                  value={ledgerEmail}
                  onChange={(e) => setLedgerEmail(e.target.value)}
                />
                <button
                  className={btnCls}
                  onClick={() => void act(async () => setLedger(await adminApi.ledgerForEmail(ledgerEmail)))}
                >
                  Inspect ledger
                </button>
                <button className={ghostCls} onClick={() => setTopupOpen(true)}>
                  Wallet top-up
                </button>
              </div>
              <div className="mt-4">
                {ledger.length > 0 ? (
                  <LedgerTable entries={ledger} searchable />
                ) : (
                  <p className="rounded-2xl border border-dashed border-white/12 px-4 py-10 text-center text-sm text-slate-500">
                    Inspect a ledger to see its entries here.
                  </p>
                )}
              </div>
            </section>
          )}

          {tab === 'tickets' && (
            <section className={panelCls}>
              <h3 className="mb-4 text-lg font-extrabold text-white">Support ticket queue</h3>
              {tickets.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/12 px-4 py-10 text-center text-sm text-slate-500">
                  No tickets in the queue.
                </p>
              ) : (
                <TicketTable tickets={tickets} showUser />
              )}
            </section>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Add bank drawer */}
      <Drawer open={addBankOpen} onClose={() => setAddBankOpen(false)} title="Add bank">
        <div className="space-y-3">
          <div>
            <label className={labelCls} htmlFor="bank-name">
              Bank name
            </label>
            <input
              id="bank-name"
              className={`${inputCls} mt-1.5`}
              placeholder="e.g. Showcase Bank"
              value={bankForm.name}
              onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="bank-code">
              Code
            </label>
            <input
              id="bank-code"
              className={`${inputCls} mt-1.5`}
              placeholder="e.g. SHOWCASE"
              value={bankForm.code}
              onChange={(e) => setBankForm({ ...bankForm, code: e.target.value })}
            />
          </div>
          <button
            className={`${btnCls} w-full py-3`}
            disabled={!bankForm.name || !bankForm.code}
            onClick={() =>
              void act(async () => {
                await adminApi.createBank({
                  name: bankForm.name,
                  code: bankForm.code,
                  maintenanceMode: false,
                  active: true,
                });
                setAddBankOpen(false);
                setBankForm({ name: '', code: '' });
              })
            }
          >
            Add bank
          </button>
        </div>
      </Drawer>

      {/* Add card drawer */}
      <Drawer open={addCardOpen} onClose={() => setAddCardOpen(false)} title="Add card offer">
        <div className="space-y-3">
          <p className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-[13px] leading-relaxed text-amber-100">
            Tokenized reference + masked number only. Never enter a raw PAN or CVV.
          </p>
          <div>
            <label className={labelCls} htmlFor="card-bank">
              Bank
            </label>
            <select
              id="card-bank"
              className={`${selectCls} mt-1.5`}
              value={cardForm.bankId}
              onChange={(e) => setCardForm({ ...cardForm, bankId: e.target.value })}
            >
              <option value="">Select bank</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          {(
            [
              ['displayName', 'Display name', 'e.g. Showcase Rewards Visa'],
              ['tokenId', 'Token ID', 'tok_…'],
              ['maskedPan', 'Masked number', '****-****-****-1234'],
              ['merchants', 'Merchants', 'AMAZON,FLIPKART'],
            ] as const
          ).map(([key, label, ph]) => (
            <div key={key}>
              <label className={labelCls} htmlFor={`card-${key}`}>
                {label}
              </label>
              <input
                id={`card-${key}`}
                className={`${inputCls} mt-1.5`}
                placeholder={ph}
                value={cardForm[key]}
                onChange={(e) => setCardForm({ ...cardForm, [key]: e.target.value })}
              />
            </div>
          ))}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls} htmlFor="card-network">
                Network
              </label>
              <select
                id="card-network"
                className={`${selectCls} mt-1.5`}
                value={cardForm.network}
                onChange={(e) => setCardForm({ ...cardForm, network: e.target.value })}
              >
                <option>VISA</option>
                <option>MASTERCARD</option>
                <option>RUPAY</option>
                <option>AMEX</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="card-type">
                Type
              </label>
              <select
                id="card-type"
                className={`${selectCls} mt-1.5`}
                value={cardForm.cardType}
                onChange={(e) => setCardForm({ ...cardForm, cardType: e.target.value })}
              >
                <option>CREDIT</option>
                <option>DEBIT</option>
              </select>
            </div>
            {(
              [
                ['discountPercent', 'Discount %'],
                ['maxDiscountRupees', 'Max discount ₹'],
                ['minRupees', 'Min order ₹'],
                ['maxRupees', 'Max order ₹'],
                ['dailyRupees', 'Daily limit ₹'],
                ['monthlyRupees', 'Monthly limit ₹'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className={labelCls} htmlFor={`card-${key}`}>
                  {label}
                </label>
                <input
                  id={`card-${key}`}
                  className={`${inputCls} mt-1.5`}
                  inputMode="decimal"
                  value={cardForm[key]}
                  onChange={(e) => setCardForm({ ...cardForm, [key]: e.target.value })}
                />
              </div>
            ))}
          </div>
          <button
            className={`${btnCls} w-full py-3`}
            disabled={!cardForm.bankId || !cardForm.displayName || !cardForm.tokenId}
            onClick={() =>
              void act(async () => {
                await adminApi.createCard({
                  bankId: Number(cardForm.bankId),
                  displayName: cardForm.displayName,
                  tokenId: cardForm.tokenId,
                  maskedPan: cardForm.maskedPan,
                  network: cardForm.network,
                  cardType: cardForm.cardType,
                  discountBasisPoints: Math.round(parseFloat(cardForm.discountPercent) * 100),
                  maxDiscountPaise: Math.round(parseFloat(cardForm.maxDiscountRupees) * 100),
                  minAmountPaise: Math.round(parseFloat(cardForm.minRupees) * 100),
                  maxAmountPaise: Math.round(parseFloat(cardForm.maxRupees) * 100),
                  dailyLimitPaise: Math.round(parseFloat(cardForm.dailyRupees) * 100),
                  monthlyLimitPaise: Math.round(parseFloat(cardForm.monthlyRupees) * 100),
                  merchants: cardForm.merchants
                    .split(',')
                    .map((m) => m.trim().toUpperCase())
                    .filter(Boolean),
                  active: true,
                });
                setAddCardOpen(false);
              })
            }
          >
            Add card offer
          </button>
        </div>
      </Drawer>

      {/* Admin top-up modal */}
      <Modal open={topupOpen} onClose={() => setTopupOpen(false)} title="Wallet top-up">
        <div className="space-y-3">
          <div>
            <label className={labelCls} htmlFor="topup-email">
              User email
            </label>
            <input
              id="topup-email"
              className={`${inputCls} mt-1.5`}
              placeholder="user@cardpool.local"
              value={topupForm.email}
              onChange={(e) => setTopupForm({ ...topupForm, email: e.target.value })}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="topup-amount-admin">
              Amount (₹)
            </label>
            <input
              id="topup-amount-admin"
              className={`${inputCls} mt-1.5`}
              inputMode="decimal"
              placeholder="1000"
              value={topupForm.rupees}
              onChange={(e) => setTopupForm({ ...topupForm, rupees: e.target.value })}
            />
          </div>
          <button
            className={`${mintBtnCls} w-full py-3`}
            disabled={!topupForm.email || !(parseFloat(topupForm.rupees) > 0)}
            onClick={() =>
              void act(async () => {
                await adminApi.topupWallet(topupForm.email, Math.round(parseFloat(topupForm.rupees) * 100));
                setTopupOpen(false);
              })
            }
          >
            Top up wallet
          </button>
        </div>
      </Modal>
    </div>
  );
}
