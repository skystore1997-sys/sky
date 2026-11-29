import {Component, type ErrorInfo, type ReactNode} from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Terjadi kesalahan aplikasi.';
    try {
      const parsed = JSON.parse(readable) as {error?: string; operationType?: string};
      if (parsed && typeof parsed.error === 'string') {
        readable = `Akses database ditolak atau terputus (${parsed.operationType || 'read'}): ${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return {hasError: true, message: readable};
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-zinc-950 p-5 text-zinc-100">
          <div className="w-full max-w-md rounded-xl border border-red-500/40 bg-zinc-900 p-6">
            <h1 className="text-lg font-bold text-white">Terjadi Gangguan Aplikasi</h1>
            <p className="mt-2 text-sm text-zinc-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[42px] w-full rounded-lg bg-orange-500 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-orange-400"
            >
              Muat Ulang Kas Casper
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
