// Small info popup: tapping an option's info icon opens this sheet with a
// plain explanation of what the option does. Used by the new adaptive
// settings and the quick setup. Closes on backdrop tap, X, or Escape.
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export default function InfoSheet({ info, onClose }) {
  useEffect(() => {
    if (!info) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [info, onClose]);

  if (!info) return null;
  // Portal: page sections use entrance animations with transforms, and a
  // transformed ancestor would trap a normally "fixed" overlay off-viewport.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={info.title}
    >
      <div className="absolute inset-0 bg-black/45 backdrop-blur-sm" />
      <div
        className="relative card-surface w-full max-w-md p-5 animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-[14px] font-bold text-gray-900 dark:text-white">{info.title}</h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 w-8 h-8 rounded-lg border border-gray-200 dark:border-white/10 text-gray-400 flex items-center justify-center hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
          >
            <X size={14} />
          </button>
        </div>
        <p className="text-[12.5px] text-gray-600 dark:text-gray-300 leading-relaxed mt-2">{info.body}</p>
        {info.note && (
          <p className="text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed mt-2">{info.note}</p>
        )}
      </div>
    </div>,
    document.body
  );
}
