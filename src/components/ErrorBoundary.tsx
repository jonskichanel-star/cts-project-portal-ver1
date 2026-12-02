import React, { Component } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  isFirestorePermissionError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare public props: Readonly<ErrorBoundaryProps>;
  declare public setState: (state: Partial<ErrorBoundaryState>) => void;

  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    isFirestorePermissionError: false
  };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const rawMessage = error?.message || 'An unexpected error occurred.';
    let friendlyMessage = rawMessage;
    let isPermissionError = false;

    try {
      const parsed = JSON.parse(rawMessage);
      if (parsed && typeof parsed === 'object' && 'operationType' in parsed && 'error' in parsed) {
        const errText = String(parsed.error || '');
        if (errText.toLowerCase().includes('permission') || errText.toLowerCase().includes('insufficient')) {
          isPermissionError = true;
          friendlyMessage = `Firebase permission denied during "${parsed.operationType}" on "${parsed.path || 'database'}". Please sign in with an authorized Google account and retry.`;
        } else {
          friendlyMessage = `Firebase ${parsed.operationType} error on "${parsed.path || 'database'}": ${errText}`;
        }
      }
    } catch {
      // Non-JSON runtime error
    }

    return {
      hasError: true,
      errorMessage: friendlyMessage,
      isFirestorePermissionError: isPermissionError
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '', isFirestorePermissionError: false });
    window.location.reload();
  };

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '', isFirestorePermissionError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6 font-sans">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl shadow-lg p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-extrabold text-slate-900">
                  {this.state.isFirestorePermissionError
                    ? 'Firebase Access / Sync Notice'
                    : 'Something went wrong'}
                </h2>
                <p className="text-xs text-slate-600 mt-1 break-words leading-relaxed">
                  {this.state.errorMessage}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={this.handleRecover}
                className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
              >
                Continue Locally
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload Dashboard</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
