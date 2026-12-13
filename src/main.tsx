import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Homeland Forge render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#120C07] px-6 text-center text-[#F5E7C6]">
          <div className="max-w-md rounded-2xl border border-[#C9963B]/60 bg-[#1D140B] p-6 shadow-2xl">
            <h1 className="font-serif text-xl font-bold text-[#F5DC9B]">Homeland Forge</h1>
            <p className="mt-2 text-sm text-[#D9BD83]">
              Ocorreu um erro inesperado ao renderizar a interface.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-xl border border-[#C9963B] bg-[#24491D] px-4 py-2 text-sm font-bold text-[#FFF4DA] hover:brightness-110"
            >
              Recarregar Página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>,
);
