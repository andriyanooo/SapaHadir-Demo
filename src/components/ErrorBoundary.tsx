import React, { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Catches runtime errors that occur during rendering (including errors thrown
 * by React.lazy chunks when they fail to load or render). Without this, any
 * render error unmounts the entire React tree and shows a blank screen.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep the error visible in the console for debugging.
    console.error('SapaHadir render error:', error, info);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="w-12 h-12 rounded-full bg-bahaya/10 flex items-center justify-center">
            <span className="text-[24px]">⚠️</span>
          </div>
          <h2 className="text-[20px] font-bold text-tinta">Tampilan gagal dimuat</h2>
          <p className="text-[14px] text-tinta-lembut max-w-md leading-relaxed">
            Terjadi kendala saat menampilkan halaman ini. Silakan muat ulang atau kembali ke halaman
            sebelumnya.
          </p>
          {this.state.message && (
            <p className="text-[12px] text-tinta-lembut/60 max-w-md break-words">{this.state.message}</p>
          )}
          <button
            type="button"
            onClick={this.handleRetry}
            className="mt-2 px-5 py-2.5 rounded-[10px] bg-laut text-white text-[14px] font-semibold cursor-pointer hover:opacity-90"
          >
            Coba lagi
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}