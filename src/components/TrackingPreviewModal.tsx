import React, { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, X } from 'lucide-react';

interface TrackingPreviewModalProps {
  url: string | null;
  onClose: () => void;
}

export const TrackingPreviewModal: React.FC<TrackingPreviewModalProps> = ({
  url,
  onClose,
}) => {
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!url) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [url, onClose]);

  if (!url) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[1px] p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Tracking Link Viewer"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl h-[82vh] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 flex-1 flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0">
              Tracking Preview
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span
              className="text-xs font-mono-tabular text-blue-700 truncate"
              title={url}
            >
              {url}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              title="Reload page"
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload</span>
            </button>

            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Open in New Tab</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close tracking viewer"
              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 relative bg-white min-h-0">
          <iframe
            key={`${url}-${reloadKey}`}
            src={url}
            title="Tracking Details Website"
            className="w-full h-full border-0"
            referrerPolicy="no-referrer"
          />
        </div>

        <div className="px-4 py-1.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between gap-4 shrink-0">
          <span>
            If a courier site blocks in-page embedding, click Open in New Tab above.
          </span>
          <span>Press Esc to close</span>
        </div>
      </div>
    </div>
  );
};
