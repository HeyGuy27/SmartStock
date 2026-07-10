import React from 'react';
import { withTranslation } from 'react-i18next';
import { AlertTriangle, RefreshCcw } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI.
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // You can also log the error to an error reporting service
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    this.setState({
      error: error,
      errorInfo: errorInfo
    });
  }

  render() {
    const { t } = this.props;
    if (this.state.hasError) {
      // You can render any custom fallback UI
      return (
        <div className="flex flex-col items-center justify-center p-10 bg-white dark:bg-slate-800 rounded-3xl border border-red-100 dark:border-red-900/50 shadow-sm min-h-[300px] w-full text-center">
          <div className="w-16 h-16 bg-red-50 dark:bg-red-900/20 rounded-2xl flex items-center justify-center text-red-500 mb-6">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 mb-3">{t('errorBoundary.title')}</h2>
          <p className="text-slate-500 dark:text-slate-400 max-w-md mb-8 text-sm leading-relaxed">
            {t('errorBoundary.description')}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="flex items-center gap-2 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 px-6 py-3 rounded-xl font-bold transition-colors"
          >
            <RefreshCcw className="w-4 h-4" /> {t('errorBoundary.reloadButton')}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default withTranslation('common')(ErrorBoundary);
