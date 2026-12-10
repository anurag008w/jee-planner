import { useEffect } from 'react';
import useStore from '../store/useStore';

// One tap has to feel finished, and a wrong tap has to be recoverable.
export default function UndoToast() {
  const undoMark = useStore((s) => s.undoState);
  const label = undoMark?.label;

  useEffect(() => {
    if (!undoMark) return undefined;
    const t = setTimeout(() => useStore.getState().dismissUndo(), 5000);
    return () => clearTimeout(t);
  }, [undoMark]);

  if (!undoMark) return null;
  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <span className="undo-toast-check" aria-hidden="true">✓</span>
      <span className="undo-toast-msg">{label}</span>
      <button
        className="undo-toast-btn"
        onClick={() => useStore.getState().undoMark()}
      >
        Undo
      </button>
    </div>
  );
}
