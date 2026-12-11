import React from 'react';
import { AlertTriangle, RefreshCw, LogOut } from 'lucide-react';
import { logoutUser } from '../services/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  details: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', details: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Something went wrong while loading NEUVO HQ.';
    let details: string | null = error?.message || null;

    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.operationType && parsed.error) {
        message = `Workspace permission or data error during ${parsed.operationType} on ${parsed.path || 'workspace'}.`;
        details = parsed.error;
      }
    } catch {
      // Plain error message
    }

    return { hasError: true, message, details };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('NEUVO HQ ErrorBoundary caught:', error, info.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '', details: null });
    window.location.reload();
  };

  handleSignOut = async () => {
    try {
      await logoutUser();
    } catch {
      // ignore
    }
    this.setState({ hasError: false, message: '', details: null });
    window.location.href = '/login';
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F3F1EC] dark:bg-[#141514] text-[#252827] dark:text-[#F2F1ED] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl p-6 shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#F5DADC]/60 dark:bg-[#982D35]/20 flex items-center justify-center text-[#982D35] dark:text-[#F5DADC] shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold">NEUVO HQ interrupted</h1>
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1 leading-relaxed">
                {this.state.message}
              </p>
            </div>
          </div>

          {this.state.details && (
            <div className="p-3 rounded-lg bg-[#FAF8F4] dark:bg-[#141514] border border-[#E5E2DC] dark:border-[#2D302D] text-xs font-mono text-[#777C78] dark:text-[#9EA39E] break-words">
              {this.state.details}
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#982D35] text-white hover:bg-[#7F242B] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reload workspace
            </button>
            <button
              type="button"
              onClick={this.handleSignOut}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E5E2DC] dark:border-[#2D302D] hover:bg-[#FAF8F4] dark:hover:bg-[#242724] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }
}
