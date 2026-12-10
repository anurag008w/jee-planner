import { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

/**
 * Styled confirmation dialog. Replaces window.confirm so destructive
 * actions get the app's own surface, type and touch targets on both
 * layouts: a centred card on laptop, a bottom sheet on phone.
 */
export default function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}) {
  const confirmRef = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => confirmRef.current?.focus(), 40);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); onCancel?.(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn confirm-layer"
      role="presentation"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel?.(); }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={body ? 'confirm-body' : undefined}
        className="confirm-card w-full sm:max-w-[400px]"
        data-tone={tone}
      >
        <div className="confirm-head">
          <span className="confirm-icon" aria-hidden="true">
            <AlertTriangle size={17} />
          </span>
          <h2 id="confirm-title" className="confirm-title">{title}</h2>
          <button onClick={onCancel} aria-label="Close" className="confirm-x">
            <X size={16} />
          </button>
        </div>
        {body && <p id="confirm-body" className="confirm-body">{body}</p>}
        <div className="confirm-actions">
          <button ref={cancelRef} onClick={onCancel} className="confirm-btn confirm-btn-ghost">{cancelLabel}</button>
          <button ref={confirmRef} onClick={onConfirm} className="confirm-btn confirm-btn-strong">{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
