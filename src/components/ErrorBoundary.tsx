import React from 'react';
import { notifySystem } from '../utils/systemNotifications';
import { applyAppUpdate } from '../hooks/usePWAInstall';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'حدث خطأ غير متوقع في النظام.',
    };
  }

  override componentDidCatch(error: Error) {
    const isChunkError =
      /Failed to fetch dynamically imported module/i.test(error.message) ||
      /error loading dynamically imported module/i.test(error.message);
    if (isChunkError && typeof window !== 'undefined') {
      try {
        const reloaded = window.sessionStorage.getItem('kanz_err_chunk_reloaded');
        if (!reloaded) {
          window.sessionStorage.setItem('kanz_err_chunk_reloaded', '1');
          void applyAppUpdate();
        }
      } catch {
        void applyAppUpdate();
      }
      return;
    }
    window.setTimeout(() => {
      notifySystem(
        'واجهت المنصة خطأً غير متوقع. أعد تحميل الصفحة لاستعادة الاستخدام.',
        'error',
        8000
      );
    }, 0);
  }

  override render() {
    if (this.state.hasError) {
      const isChunkError =
        /Failed to fetch dynamically imported module/i.test(this.state.errorMessage) ||
        /error loading dynamically imported module/i.test(this.state.errorMessage);

      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F7F6F2] text-[#121619] flex items-center justify-center p-6"
        >
          <div className="max-w-lg w-full bg-white border border-[#E2DFD7] rounded-xl p-8 space-y-4">
            <h1 className="text-xl font-bold text-[#121619]">
              {isChunkError ? 'تحديث تلقائي في المنصة' : 'تنبيه تقني في منصة كنز اليمن'}
            </h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              {isChunkError
                ? 'تم تحديث بعض ملفات المنصة البرمجية على الخادم. يُرجى إعادة تحميل المنصة لاستعادة العرض المباشر بأحدث نسخة.'
                : 'واجه النظام خطأً أثناء معالجة البيانات. يمكنك إعادة تحميل الصفحة أو التواصل مع فريق الدعم الفني عبر القنوات الرسمية للمنصة.'}
            </p>
            <pre className="text-xs bg-[#F7F6F2] border border-[#E2DFD7] p-3 rounded-lg overflow-auto text-left dir-ltr font-mono-num">
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.sessionStorage.removeItem('kanz_err_chunk_reloaded');
                  if (isChunkError) {
                    void applyAppUpdate();
                  } else {
                    window.location.reload();
                  }
                }
              }}
              className="px-5 py-2.5 bg-[#0E7C5B] text-white text-sm font-medium rounded-lg hover:bg-[#0B6449] transition-colors cursor-pointer"
            >
              {isChunkError ? 'تحديث إلى أحدث نسخة' : 'إعادة تحميل المنصة'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
