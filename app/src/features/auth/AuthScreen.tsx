import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { authApi } from '../../api/endpoints';
import type { AuthState } from '../../types/domain';
import { Logo } from '../../components/ui/Logo';
import { btnCls, fadeUp, inputCls } from '../../components/ui/styles';

const SANDBOX_ACCOUNTS = [
  { role: 'User', email: 'user@cardpool.local', password: 'User@12345' },
  { role: 'Admin', email: 'admin@cardpool.local', password: 'Admin@123' },
  { role: 'Support', email: 'support@cardpool.local', password: 'Support@123' },
];

export function AuthScreen({ onAuth }: { onAuth: (a: AuthState) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('user@cardpool.local');
  const [password, setPassword] = useState('User@12345');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (mode === 'register') {
        await authApi.register(email, password, fullName);
      }
      const a = await authApi.login(email, password);
      onAuth(a);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid min-h-screen w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2">
      <motion.section
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={0}
        className="hidden lg:block"
      >
        <Logo size="lg" />
        <h1 className="mt-10 text-5xl font-extrabold leading-[1.05] tracking-tight text-white">
          Every bank offer.
          <br />
          <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-emerald-300 bg-clip-text text-transparent">
            One flat ₹5 fee.
          </span>
        </h1>
        <p className="mt-5 max-w-md text-base leading-relaxed text-slate-400">
          Discover eligible card discounts on Amazon &amp; Flipkart, fund a hold from your wallet or UPI, and
          pay with a tokenized card — no raw card numbers, ever. Failure? Your hold is released in full.
        </p>
        <div className="mt-8 grid max-w-md grid-cols-3 gap-3">
          {[
            ['₹5', 'flat commission'],
            ['0', 'raw PAN / CVV stored'],
            ['100%', 'hold released on failure'],
          ].map(([v, l]) => (
            <div key={l} className="glass rounded-2xl p-4">
              <p className="tnum text-2xl font-extrabold text-white">{v}</p>
              <p className="mt-1 text-[11px] font-medium leading-tight text-slate-400">{l}</p>
            </div>
          ))}
        </div>
      </motion.section>

      <motion.section
        variants={fadeUp}
        initial="hidden"
        animate="show"
        custom={1}
        className="mx-auto w-full max-w-md"
      >
        <div className="mb-6 lg:hidden">
          <Logo size="lg" />
        </div>
        <div className="glass rounded-[28px] p-6 sm:p-8">
          <h2 className="text-2xl font-extrabold tracking-tight text-white">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">Sandbox environment — demo money only.</p>

          <div className="relative mt-6 grid grid-cols-2 rounded-2xl border border-white/10 bg-white/[0.04] p-1">
            {(['login', 'register'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`relative rounded-xl py-2 text-sm font-semibold capitalize transition ${mode === m ? 'text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {mode === m && (
                  <motion.span
                    layoutId="auth-tab"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500"
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
                <span className="relative">{m}</span>
              </button>
            ))}
          </div>

          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <AnimatePresence initial={false}>
              {mode === 'register' && (
                <motion.div
                  key="name"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <input
                    className={inputCls}
                    placeholder="Full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    autoComplete="name"
                  />
                </motion.div>
              )}
            </AnimatePresence>
            <input
              className={inputCls}
              placeholder="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
            <input
              className={inputCls}
              placeholder="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-3.5 py-2.5 text-sm text-rose-200"
              >
                {error}
              </motion.p>
            )}
            <button className={`${btnCls} w-full py-3 text-[15px]`} disabled={busy} type="submit">
              {busy ? 'Please wait…' : mode === 'login' ? 'Login to CardPool' : 'Create account'}
            </button>
          </form>

          <div className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200">
              Sandbox demo accounts — tap to fill
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {SANDBOX_ACCOUNTS.map((a) => (
                <button
                  key={a.role}
                  className={`rounded-xl border px-2 py-2.5 text-xs font-bold transition active:scale-[.97] ${
                    email === a.email
                      ? 'border-amber-300/50 bg-amber-300/15 text-amber-100'
                      : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.09]'
                  }`}
                  onClick={() => {
                    setMode('login');
                    setEmail(a.email);
                    setPassword(a.password);
                  }}
                >
                  {a.role}
                </button>
              ))}
            </div>
            <p className="tnum mt-3 text-xs leading-relaxed text-amber-100/80">
              {email} · Sandbox OTP <strong className="text-amber-100">123456</strong>
            </p>
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">
          Tokenized cards only · double-entry ledger · PCI-DSS aligned design
        </p>
      </motion.section>
    </div>
  );
}
