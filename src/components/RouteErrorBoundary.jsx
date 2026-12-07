import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";

class RouteErrorBoundaryInner extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[RouteErrorBoundary] Caught route/render error:", error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  handleHardReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const message = String(this.state.error?.message || "Unexpected page error.");
    const isChunkOrOptimizeError =
      /dynamically imported module|outdated optimize dep|loading chunk|failed to fetch/i.test(
        message
      );

    return (
      <div className="min-h-[70vh] w-full flex items-center justify-center p-4 bg-[#f0f4f9]">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-amber-200 bg-amber-50 text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">
              {isChunkOrOptimizeError
                ? "Page Module Needs Refresh"
                : "Something went wrong loading this page"}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {isChunkOrOptimizeError
                ? "The development server updated optimized dependencies or a page module failed to load. Reloading will fetch the latest bundle."
                : message}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <span>Try Again</span>
            </button>

            <button
              type="button"
              onClick={this.handleHardReload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b295c] hover:bg-[#082046] px-4 py-2 text-xs font-semibold text-white shadow-xs transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reload Page</span>
            </button>

            {this.props.onGoHome && (
              <button
                type="button"
                onClick={this.props.onGoHome}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 px-3.5 py-2 text-xs font-semibold text-[#0284c7] transition cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Home</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

export default function RouteErrorBoundary({ children }) {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <RouteErrorBoundaryInner
      resetKey={location.pathname}
      onGoHome={() => navigate("/", { replace: true })}
    >
      {children}
    </RouteErrorBoundaryInner>
  );
}
