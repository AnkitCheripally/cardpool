import { Component, type ErrorInfo, type ReactNode } from 'react';
import { btnCls } from './styles';

interface Props {
  children: ReactNode;
}
interface State {
  error: Error | null;
}

/** Last-resort boundary: a render crash shows a recoverable fallback, never a blank page. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Intentionally no console logging in production; wire to Sentry/etc. here when adopted.
    void error;
    void info;
  }
  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto grid min-h-[60vh] max-w-md place-items-center px-4 text-center">
        <div className="glass rounded-3xl p-8">
          <h2 className="text-xl font-extrabold text-white">Something went wrong</h2>
          <p className="mt-2 text-sm text-slate-400">
            The app hit an unexpected error. Your wallet and holds are safe on the server.
          </p>
          <button className={`${btnCls} mt-5`} onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      </div>
    );
  }
}
