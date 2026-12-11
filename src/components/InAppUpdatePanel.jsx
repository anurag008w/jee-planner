import { useEffect, useState } from 'react';
import {
  Download, ExternalLink, CheckCircle2, AlertCircle, ArrowRight, ShieldCheck,
  FolderOpen, RotateCcw, FolderTree,
} from 'lucide-react';
import { formatBytes, normalizeVersion } from '../lib/inAppUpdate';

/** Where the downloaded APK is kept, with a change button. */
export function UpdateStorageRow({ updater }) {
  const { native, storage, chooseFolder, resetFolder } = updater;
  const [busy, setBusy] = useState(false);
  if (!native || !storage) return null;
  const isFolder = storage.mode === 'folder';
  const hint = isFolder
    ? 'Download ki hui APK yahin save hogi.'
    : 'Default: phone ke Downloads folder me JEE Planner/ ke andar.';

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  return (
    <div className="mt-3 rounded-2xl border border-gray-200/80 bg-gray-50/70 p-3 dark:border-white/10 dark:bg-white/[.04]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          {isFolder ? <FolderTree size={15} className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-300" /> : <FolderOpen size={15} className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-300" />}
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.14em] text-gray-500 dark:text-gray-400">APK save location</p>
            <p className="truncate text-xs font-semibold text-gray-800 dark:text-gray-100">
              {storage.label}{!isFolder && <span className="ml-1 font-normal text-gray-500 dark:text-gray-400">(default)</span>}
            </p>
            <p className="truncate text-[10px] text-gray-500 dark:text-gray-400">{hint}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button className="btn btn-secondary px-3 py-1.5 text-[11px]" disabled={busy} onClick={() => run(chooseFolder)}>
            <FolderOpen size={12} /> {isFolder ? 'Change' : 'Choose folder'}
          </button>
          {isFolder && (
            <button className="btn btn-secondary px-2.5 py-1.5 text-[11px]" disabled={busy} onClick={() => run(resetFolder)} title="Back to Downloads">
              <RotateCcw size={12} /> Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The update action inside Settings → Updates.
 * On the web it stays a plain release link. Inside the Android app it becomes a
 * real in-app update: download with progress, keep a copy where the user chose,
 * then the Android installer.
 */
export default function InAppUpdatePanel({ updater, latest, releasesUrl }) {
  const {
    native, available, asset, phase, percent, received, total, error,
    start, cancel, retryInstall, grantPermission, refreshPermission, version, saved, storage,
  } = updater;
  const [grantHint, setGrantHint] = useState(false);

  useEffect(() => {
    if (phase !== 'permission' || !native) return undefined;
    const id = window.setInterval(() => { refreshPermission(); }, 2000);
    return () => window.clearInterval(id);
  }, [phase, refreshPermission, native]);

  const fallbackLink = asset?.browser_download_url || releasesUrl;
  const tag = normalizeVersion(latest?.tag_name);

  if (!native) {
    return asset ? (
      <a className="btn btn-primary px-3 py-2 text-xs" href={asset.browser_download_url}>
        <Download size={13} /> Download APK
      </a>
    ) : null;
  }

  if (phase === 'downloading') {
    const shown = percent >= 0 ? percent : 0;
    return (
      <div className="w-full sm:min-w-[260px]">
        <div className="flex items-center justify-between text-[11px] font-semibold text-gray-600 dark:text-gray-300">
          <span>Downloading v{tag}</span>
          <span className="tabular-nums">{shown}%</span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--accent-soft, rgba(99,102,241,.18))' }}>
          <div
            className="h-full rounded-full transition-[width] duration-200"
            style={{ width: `${Math.max(4, shown)}%`, background: 'var(--accent, #4f46e5)' }}
          />
        </div>
        <div className="mt-1 flex items-center justify-between text-[10px] text-gray-500 dark:text-gray-400">
          <span className="tabular-nums">{formatBytes(received)} of {formatBytes(total || asset?.size || 0)}</span>
          <button className="underline underline-offset-2" onClick={cancel}>Cancel</button>
        </div>
      </div>
    );
  }

  if (phase === 'installing') {
    return (
      <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
        <Download size={14} className="animate-pulse" /> Opening the Android installer…
      </div>
    );
  }

  if (phase === 'permission') {
    return (
      <div className="w-full sm:min-w-[280px]">
        <div className="flex items-start gap-2 text-[11px] leading-relaxed text-gray-700 dark:text-gray-200">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-indigo-600 dark:text-indigo-300" />
          <span>
            Android ko ek baar ijazat chahiye. Settings me <b>Allow from this source</b> on karo, wapas aao, phir Install dabao.
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className="btn btn-primary px-3 py-2 text-xs" onClick={() => { setGrantHint(true); grantPermission(); }}>
            <ArrowRight size={13} /> Open settings
          </button>
          <button className="btn btn-secondary px-3 py-2 text-xs" onClick={retryInstall}>
            <Download size={13} /> Install now
          </button>
        </div>
        {grantHint && <p className="mt-1.5 text-[10px] text-gray-500 dark:text-gray-400">Allow on karne ke baad yahin wapas aake Install dabao.</p>}
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="w-full sm:min-w-[280px]">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size={14} /> Installer khul gaya. <b>Install</b> dabao.
        </div>
        {saved && !saved.error && (
          <p className="mt-1 flex items-start gap-1.5 text-[10px] text-gray-600 dark:text-gray-300">
            <FolderOpen size={11} className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">Saved: <b>{saved.label}</b>{saved.name ? ` · ${saved.name}` : ''}</span>
          </p>
        )}
        {saved?.error && (
          <p className="mt-1 text-[10px] text-amber-700 dark:text-amber-300">
            Install ke liye file ready hai, par aapke folder me copy nahi ho payi ({saved.error}). Folder dobara choose karo.
          </p>
        )}
        <p className="mt-1 text-[10px] text-gray-500 dark:text-gray-400">
          Purana version usi jagah update hoga, data safe rahega. APK phone me rahegi{storage?.mode === 'folder' ? ' - aapke chune hue folder me' : ''}.
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <button className="btn btn-secondary px-3 py-2 text-[11px]" onClick={retryInstall}>Install again</button>
          <a className="text-[10px] underline underline-offset-2 text-gray-500 dark:text-gray-400" href={fallbackLink} target="_blank" rel="noreferrer">Browser se download</a>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="w-full sm:min-w-[260px]">
        <div className="flex items-start gap-2 text-xs text-red-600 dark:text-red-300">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>{error || 'Update nahi ho paya.'}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className="btn btn-primary px-3 py-2 text-xs" onClick={start}><Download size={13} /> Try again</button>
          <a className="btn btn-secondary px-3 py-2 text-xs" href={fallbackLink} target="_blank" rel="noreferrer">
            <ExternalLink size={13} /> Browser se download
          </a>
        </div>
      </div>
    );
  }

  if (available) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary px-3 py-2 text-xs" onClick={start}>
          <Download size={13} /> Update in app
        </button>
        <a className="btn btn-secondary px-3 py-2 text-xs" href={fallbackLink} target="_blank" rel="noreferrer">
          <ExternalLink size={13} /> Browser
        </a>
      </div>
    );
  }

  return (
    <span className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
      <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
      {version ? `v${normalizeVersion(version)} — latest` : 'Latest version'}
    </span>
  );
}
