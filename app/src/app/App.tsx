import { Suspense, lazy } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { authApi } from '../api/endpoints';
import { useAuth } from '../hooks/useAuth';
import { Role } from '../types/domain';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { Skeleton } from '../components/ui/Feedback';
import { Logo } from '../components/ui/Logo';
import { Pill } from '../components/ui/Pill';
import { ghostCls } from '../components/ui/styles';
import { AuthScreen } from '../features/auth/AuthScreen';
import { UserFlow } from '../features/checkout/UserFlow';

/** Admin (incl. recharts) is code-split: regular users never download it. */
const AdminDashboard = lazy(() =>
  import('../features/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

export function App() {
  const { auth, updateAuth } = useAuth();

  return (
    <MotionConfig reducedMotion="user">
      <div className="aurora relative min-h-screen overflow-x-clip">
        <div className="aurora-orb pointer-events-none absolute -top-32 right-[8%] h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
        <div
          className="aurora-orb pointer-events-none absolute bottom-[-120px] left-[4%] h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl"
          style={{ animationDelay: '-6s' }}
        />
        <div className="relative">
          {!auth ? (
            <AuthScreen onAuth={updateAuth} />
          ) : (
            <div className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
              <header className="sticky top-0 z-40 -mx-4 border-b border-white/[0.06] bg-obsidian/70 px-4 py-3.5 backdrop-blur-xl sm:-mx-6 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Logo />
                  <div className="flex items-center gap-2.5 text-sm">
                    <Pill
                      tone={
                        auth.role === Role.Admin
                          ? 'indigo'
                          : auth.role === Role.SupportAgent
                            ? 'amber'
                            : 'mint'
                      }
                    >
                      {auth.role}
                    </Pill>
                    <span className="tnum hidden text-slate-400 sm:inline">{auth.email}</span>
                    <button
                      className={ghostCls}
                      onClick={async () => {
                        try {
                          await authApi.logout(auth.refreshToken);
                        } catch {
                          /* session cleared regardless */
                        }
                        updateAuth(null);
                      }}
                    >
                      Logout
                    </button>
                  </div>
                </div>
              </header>
              <motion.main
                key={auth.role}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="pt-6"
              >
                <ErrorBoundary>
                  {auth.role === Role.Admin || auth.role === Role.SupportAgent ? (
                    <Suspense fallback={<Skeleton className="h-96" />}>
                      <AdminDashboard role={auth.role} />
                    </Suspense>
                  ) : (
                    <UserFlow />
                  )}
                </ErrorBoundary>
              </motion.main>
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
