import { useEffect, useMemo, useState } from 'react';
import useStore from '../store/useStore';
import { DESIGNS, PAGES } from '../theme/designs';
import { APP_ICONS, iconUrl } from '../lib/appIcons';
import { APP_SPLASHES } from '../lib/appSplashes';
import InfoSheet from '../components/InfoSheet';
import InAppUpdatePanel, { UpdateStorageRow } from '../components/InAppUpdatePanel';
import { useInAppUpdate } from '../lib/inAppUpdate';
import { formatDateShort } from '../utils/helpers';
import {
  Settings2, CalendarDays, RefreshCw, Download, Upload, Palette, RotateCcw,
  Github, CheckCircle2, AlertCircle, ExternalLink, Sparkles, MonitorCog,
  Layers, Star, Plus, BrainCircuit, Info, Wand2, Crown,
} from 'lucide-react';

const APP_VERSION = String(import.meta.env.VITE_APP_VERSION || 'dev').replace(/^v/, '');

const ICON_INFO = {
  title: 'App icon',
  body: 'Pick a cinematic icon. It updates the logo inside the app, the browser tab icon and the install icon right away. On the Android app the home-screen icon also switches after a moment.',
};
const SPLASH_INFO = {
  title: 'Splash screen',
  body: 'Pick the cinematic opening screen: the animated intro, wordmark and background you see while the app loads. It shows the next time the app opens.',
};
const RELEASE_API = 'https://api.github.com/repos/anurag008w/jee-planner/releases/latest';
const RELEASES_URL = 'https://github.com/anurag008w/jee-planner/releases';
const AUTO_UPDATE_KEY = 'jee-planner-auto-updates';
const LAST_CHECK_KEY = 'jee-planner-last-update-check';
const LAST_RELEASE_KEY = 'jee-planner-latest-release';

const ALL_INDIAN_HOLIDAYS = [
  // 2026
  { date: '2026-10-02', label: 'Gandhi Jayanti' },
  { date: '2026-10-20', label: 'Dussehra / Vijayadashami' },
  { date: '2026-11-06', label: 'Dhanteras / Diwali Break' },
  { date: '2026-11-09', label: 'Govardhan Puja' },
  { date: '2026-11-11', label: 'Bhai Dooj' },
  { date: '2026-11-16', label: 'Chhath Puja' },
  { date: '2026-11-24', label: 'Guru Nanak Jayanti' },
  { date: '2026-12-25', label: 'Christmas' },
  // 2027
  { date: '2027-01-01', label: "New Year's Day" },
  { date: '2027-01-26', label: 'Republic Day' },
  { date: '2027-03-08', label: 'Maha Shivratri' },
  { date: '2027-03-23', label: 'Holi' },
  { date: '2027-03-31', label: 'Eid-ul-Fitr' },
  { date: '2027-04-14', label: 'Ambedkar Jayanti' },
  { date: '2027-04-16', label: 'Ram Navami' },
  { date: '2027-10-29', label: 'Diwali' },
  { date: '2027-11-08', label: 'Chhath Puja' },
  { date: '2027-11-12', label: 'Guru Nanak Jayanti' },
];


// Icon tile that is never blank: a placeholder fills the box immediately and the
// artwork fades in only once the browser has decoded it.
function IconTile({ id, className = '', imgClassName = '', alt = '', letter = 'R' }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <span className={`relative grid place-items-center overflow-hidden bg-gradient-to-br from-[#2b3048] to-[#12141f] ${className}`}>
      {!ready && !failed && (
        <span aria-hidden="true" className="absolute inset-0 bg-white/[.06]">
          <span className="absolute inset-0 animate-pulse bg-white/[.05]" />
        </span>
      )}
      {failed && <span className="relative text-[15px] font-black text-white/70">{letter}</span>}
      <img
        src={iconUrl(id, 512)}
        alt={alt}
        loading="eager"
        decoding="sync"
        onLoad={() => setReady(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-200 ${ready ? 'opacity-100' : 'opacity-0'} ${imgClassName}`}
      />
    </span>
  );
}

export default function SettingsPage() {
  useEffect(() => {
    // Decode the icon artwork before the picker scrolls into view.
    APP_ICONS.forEach((icon) => { const im = new Image(); im.src = iconUrl(icon.id, 512); });
  }, []);
  const consolidationReport = useStore((state) => state.boardConsolidationReport);
  const { theme, toggleTheme, settings, appIcon, setAppIcon, appSplash, setAppSplash, setPreviewDate, setStartDate, setAutoShift, setSundaysOff, setSaturdaysOff, setAdaptivePhases, toggleOffDay, setPhaseRanges, resetPhaseRanges, exportBackup, importBackup, batches, activeBatchId, defaultBatchId, setActiveBatch, setDefaultBatch, setBatchModalOpen, adaptive, setAdaptive, setSetupDone, designDefault, designByPage, setDesignDefault, setPageDesign } = useStore();
  const planBatch = batches?.[activeBatchId] || null;
  const planDataset = planBatch?.datasetVersion || 'built-in plan';
  const planLectures = (planBatch?.lectures || []).length;
  const planItems = (planBatch?.planItems || []).length;
  const planMerged = consolidationReport?.merged || 0;

  const [info, setInfo] = useState(null);
  const adaptiveCfg = { enabled: true, rescueDay: true, practiceAutoSize: true, honestPacing: true, timelineLearning: true, sundayRoutine: true, ...(adaptive || {}) };
  const adaptiveOn = adaptiveCfg.enabled !== false;

  const ADAPTIVE_INFO = {
    enabled: {
      title: 'Adaptive plan',
      body: 'The app watches your real pattern - lectures finished, blocks marked, days paused - and adjusts your day to match. Everything it changes is gentle, reversible and listed below. Turn this off and the planner works exactly as before.',
      note: 'Turning this OFF disables all four options below. Turning it back ON restores them.',
    },
    rescueDay: {
      title: 'Comeback day',
      body: 'After 2 or more days with no studying, the app stops showing you the full wall of pending work. Today shrinks to one lecture and one short practice - a small win that restarts the streak. No guilt messages, ever.',
      note: 'Depends on: Adaptive plan (above).',
    },
    practiceAutoSize: {
      title: 'Practice auto-sizing',
      body: 'Miss practice 2 days in a row and the practice block gets shorter (45 to 30 to 20 minutes) so it is easier to start. Finish it 2 days in a row and it grows back. Your saved routine is never rewritten - the block just flexes.',
      note: 'Depends on: Adaptive plan. Needs a Practice block in your routine (Routine page can add one).',
    },
    honestPacing: {
      title: 'Honest pacing',
      body: 'When the plan asks for more lectures per day than you actually manage, the Routine page shows your real pace and the honest finish date alongside it, so you plan around reality instead of guilt.',
      note: 'Depends on: Adaptive plan.',
    },
    timelineLearning: {
      title: 'Learns your start time',
      body: 'After a few days of marking blocks, the app notices when you actually start studying and offers to move your day start there with one tap. It never changes the time on its own. This also keeps late starts sane: if you begin at 5 PM, the day compresses so every block still fits before midnight instead of dinner landing at 2 AM.',
      note: 'Depends on: Adaptive plan.',
    },
    sundayRoutine: {
      title: 'Sunday revision day',
      body: 'Sunday stops looking like a weekday. It gets its own routine: revision and practice only, no lectures, and a shorter day. Edit it any time on the Routine page under Routine Settings (Weekday / Sunday tabs). Lectures were never scheduled on Sundays anyway - this changes what the day looks like, not the plan.',
      note: 'Depends on: Adaptive plan. Turn this off and Sunday uses the same blocks as every other day.',
    },
    setup: {
      title: 'Quick setup',
      body: 'The first-run setup: pick your batch, usual wake time and rough study hours, and the app seeds your daily routine from it. Running it again replaces your current routine blocks.',
    },
  };

  const currentBatch = batches?.[activeBatchId] || { name: 'JEE Master 2026' };
  const lectures = currentBatch.lectures || [];

  const activeBatchOrigStart = useMemo(() => {
    const dates = [...new Set(lectures.map(l => l.newStudyDate))].filter(Boolean).sort();
    return dates[0] || currentBatch.dashboard?.startDate || '2026-09-11';
  }, [lectures, currentBatch]);

  const activeBatchOrigEnd = useMemo(() => {
    const dates = [...new Set(lectures.map(l => l.newStudyDate))].filter(Boolean).sort();
    return dates[dates.length - 1] || currentBatch.dashboard?.endDate || '2026-12-25';
  }, [lectures, currentBatch]);

  const [customOffInput, setCustomOffInput] = useState('');

  const batchHolidays = useMemo(() => {
    const start = settings.startDate || activeBatchOrigStart;
    const endBuffer = new Date(activeBatchOrigEnd);
    endBuffer.setDate(endBuffer.getDate() + 45);
    const endLimit = endBuffer.toISOString().slice(0, 10);

    const inRange = ALL_INDIAN_HOLIDAYS.filter(h => {
      const day = new Date(h.date).getDay();
      return h.date >= start && h.date <= endLimit && day !== 0 && day !== 6;
    });
    const knownDates = new Set(inRange.map(h => h.date));
    const userCustomOffs = (settings.offDays || [])
      .filter(d => {
        const day = new Date(d).getDay();
        return d >= start && !knownDates.has(d) && day !== 0 && day !== 6;
      })
      .map(d => ({ date: d, label: 'Custom Off Day' }));

    return [...inRange, ...userCustomOffs].sort((a, b) => a.date.localeCompare(b.date));
  }, [settings.startDate, settings.offDays, activeBatchOrigStart, activeBatchOrigEnd]);

  const allBatchHolidaysOff = batchHolidays.length > 0 && batchHolidays.every(h => (settings.offDays || []).includes(h.date));

  const toggleAllBatchHolidays = () => {
    if (allBatchHolidaysOff) {
      const toRemove = new Set(batchHolidays.map(h => h.date));
      const nextOff = (settings.offDays || []).filter(d => !toRemove.has(d));
      useStore.getState().updateActiveBatchState(b => ({
        ...b,
        settings: { ...b.settings, offDays: nextOff }
      }));
    } else {
      const nextOff = [...new Set([...(settings.offDays || []), ...batchHolidays.map(h => h.date)])].sort();
      useStore.getState().updateActiveBatchState(b => ({
        ...b,
        settings: { ...b.settings, offDays: nextOff }
      }));
    }
  };

  const handleAddCustomOff = () => {
    if (!customOffInput) return;
    if (!(settings.offDays || []).includes(customOffInput)) {
      toggleOffDay(customOffInput);
    }
    setCustomOffInput('');
  };

  const [backupMsg, setBackupMsg] = useState('');
  const [autoUpdates, setAutoUpdates] = useState(() => localStorage.getItem(AUTO_UPDATE_KEY) !== 'false');
  const [latest, setLatest] = useState(() => {
    try { return JSON.parse(localStorage.getItem(LAST_RELEASE_KEY) || 'null'); } catch { return null; }
  });
  const [lastChecked, setLastChecked] = useState(() => localStorage.getItem(LAST_CHECK_KEY) || '');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState('');

  const weekdayFullyOff = (weekday) => {
    const offSet = new Set(settings.offDays || []);
    const start = settings.startDate || activeBatchOrigStart;
    if (!start || !activeBatchOrigEnd) return false;
    const d = new Date(start + 'T00:00:00');
    const end = new Date(activeBatchOrigEnd + 'T00:00:00');
    let found = false;
    while (d <= end) {
      if (d.getDay() === weekday) {
        found = true;
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (!offSet.has(iso)) return false;
      }
      d.setDate(d.getDate() + 1);
    }
    return found;
  };
  const sundayOn = weekdayFullyOff(0);
  const saturdayOn = weekdayFullyOff(6);
  const adaptivePhasesOn = settings.adaptivePhases !== false;

  const updateAvailable = useMemo(() => {
    if (APP_VERSION === 'dev') return false;
    const v = latest?.tag_name?.replace(/^v/, '');
    if (!v) return false;
    const a = v.split('.').map(Number), b = APP_VERSION.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    return false;
  }, [latest]);

  const updater = useInAppUpdate({ latest, installedVersion: APP_VERSION });

  const handleCheck = async () => {
    setChecking(true); setCheckError('');
    try {
      const res = await fetch(RELEASE_API, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
      const data = await res.json();
      setLatest(data);
      const now = new Date().toISOString();
      setLastChecked(now);
      localStorage.setItem(LAST_RELEASE_KEY, JSON.stringify(data));
      localStorage.setItem(LAST_CHECK_KEY, now);
    } catch (err) {
      setCheckError('Update check failed. Check your connection.');
    } finally { setChecking(false); }
  };

  const toggleAutoUpdates = () => {
    const next = !autoUpdates;
    setAutoUpdates(next);
    localStorage.setItem(AUTO_UPDATE_KEY, String(next));
  };

  const handleExport = () => {
    const data = exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `jee-planner-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click(); URL.revokeObjectURL(url);
    setBackupMsg('Backup downloaded successfully.');
    setTimeout(() => setBackupMsg(''), 3000);
  };

  const handleImport = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { importBackup(reader.result); setBackupMsg('Backup restored successfully.'); }
      catch (err) { setBackupMsg(`Restore failed: ${err.message}`); }
      setTimeout(() => setBackupMsg(''), 4000);
    };
    reader.readAsText(file); e.target.value = '';
  };

  return (
    <div className="settings-page ui-settings space-y-6 animate-fadeIn pb-8">
      <div className="flex items-start justify-between gap-4">
        <div><div className="flex items-center gap-3"><div><h1 className="page-title">Settings</h1><p className="page-sub">Batches, appearance, backups.</p></div></div></div>
      </div>

      <section className="card-surface p-5 md:p-6">
        <SectionTitle icon={Layers} title="Batches & Profiles" subtitle="Pick the batch that opens by default." />
        <div className="mt-5 space-y-4">
          <Row title="Active study batch">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={activeBatchId}
                onChange={(e) => setActiveBatch(e.target.value)}
                className="field w-auto text-xs font-semibold"
              >
                {Object.values(batches || {}).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.id === defaultBatchId ? '★ (Default)' : ''}
                  </option>
                ))}
              </select>
              <button
                onClick={() => setBatchModalOpen(true)}
                className="btn btn-primary px-3 py-2 text-xs flex items-center gap-1.5"
              >
                <Layers size={13} /> Manage Batches
              </button>
            </div>
          </Row>
          <Row title="Default startup batch">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-gray-800 dark:text-gray-200 min-w-0 break-words">
                {batches?.[defaultBatchId]?.name || 'JEE Master 2026'}
              </span>
              {activeBatchId !== defaultBatchId ? (
                <button
                  onClick={() => setDefaultBatch(activeBatchId)}
                  className="btn btn-secondary px-3 py-1.5 text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1"
                >
                  <Star size={12} /> Set active as default
                </button>
              ) : (
                <span className="pill bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 text-[10px] font-bold flex items-center gap-1">
                  <Star size={10} className="fill-amber-500 text-amber-500" /> Currently Default
                </span>
              )}
            </div>
          </Row>
        </div>
      </section>

      <section className="card-surface p-5 md:p-6">
        <SectionTitle
          icon={BrainCircuit}
          title="Adaptive plan"
          subtitle="Learns from how you actually study and adjusts your day. Tap any option for what it does."
        />
        <div className="mt-4 divide-y divide-gray-100 dark:divide-white/5">
          <AdaptiveRow
            title="Adaptive plan"
            on={adaptiveOn}
            onToggle={() => setAdaptive({ enabled: !adaptiveOn })}
            onInfo={() => setInfo(ADAPTIVE_INFO.enabled)}
          />
          <AdaptiveRow
            title="Comeback day"
            on={adaptiveOn && adaptiveCfg.rescueDay !== false}
            disabled={!adaptiveOn}
            onToggle={() => setAdaptive({ rescueDay: !adaptiveCfg.rescueDay })}
            onInfo={() => setInfo(adaptiveOn ? ADAPTIVE_INFO.rescueDay : { ...ADAPTIVE_INFO.rescueDay, note: 'Turn ON Adaptive plan first - this option depends on it.' })}
          />
          <AdaptiveRow
            title="Practice auto-sizing"
            on={adaptiveOn && adaptiveCfg.practiceAutoSize !== false}
            disabled={!adaptiveOn}
            onToggle={() => setAdaptive({ practiceAutoSize: !adaptiveCfg.practiceAutoSize })}
            onInfo={() => setInfo(adaptiveOn ? ADAPTIVE_INFO.practiceAutoSize : { ...ADAPTIVE_INFO.practiceAutoSize, note: 'Turn ON Adaptive plan first - this option depends on it.' })}
          />
          <AdaptiveRow
            title="Honest pacing"
            on={adaptiveOn && adaptiveCfg.honestPacing !== false}
            disabled={!adaptiveOn}
            onToggle={() => setAdaptive({ honestPacing: !adaptiveCfg.honestPacing })}
            onInfo={() => setInfo(adaptiveOn ? ADAPTIVE_INFO.honestPacing : { ...ADAPTIVE_INFO.honestPacing, note: 'Turn ON Adaptive plan first - this option depends on it.' })}
          />
          <AdaptiveRow
            title="Learns your start time"
            on={adaptiveOn && adaptiveCfg.timelineLearning !== false}
            disabled={!adaptiveOn}
            onToggle={() => setAdaptive({ timelineLearning: !adaptiveCfg.timelineLearning })}
            onInfo={() => setInfo(adaptiveOn ? ADAPTIVE_INFO.timelineLearning : { ...ADAPTIVE_INFO.timelineLearning, note: 'Turn ON Adaptive plan first - this option depends on it.' })}
          />
          <AdaptiveRow
            title="Sunday revision day"
            on={adaptiveOn && adaptiveCfg.sundayRoutine !== false}
            disabled={!adaptiveOn}
            onToggle={() => setAdaptive({ sundayRoutine: !adaptiveCfg.sundayRoutine })}
            onInfo={() => setInfo(adaptiveOn ? ADAPTIVE_INFO.sundayRoutine : { ...ADAPTIVE_INFO.sundayRoutine, note: 'Turn ON Adaptive plan first - this option depends on it.' })}
          />
        </div>
        <div className="mt-3 pt-3 border-t border-gray-100 dark:border-white/5 flex items-center justify-between gap-3">
          <button
            onClick={() => setInfo(ADAPTIVE_INFO.setup)}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-indigo-500 transition-colors"
          >
            <Wand2 size={13} className="text-indigo-500" /> First-time quick setup
            <Info size={12} className="text-gray-400" />
          </button>
          <button onClick={() => setSetupDone(false)} className="btn btn-secondary px-3 py-1.5 text-xs">
            Run again
          </button>
        </div>
      </section>

      <section className="card-surface p-5 md:p-6">
        <SectionTitle
          icon={CalendarDays}
          title={`Schedule — ${currentBatch.name}`}
          subtitle={`Control how lecture plan is resolved for ${currentBatch.name}.`}
        />
        <div className="mt-5 space-y-4">
          <Row
            title="Schedule start date"
            desc={`The whole plan recalculates from day 1. Original batch start: ${formatDateShort(activeBatchOrigStart)}`}
          >
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={settings.startDate || activeBatchOrigStart || ''}
                onChange={e => setStartDate(e.target.value)}
                className="field w-auto"
              />
              <button
                className="btn btn-secondary px-3 py-2 text-xs flex items-center gap-1"
                onClick={() => setStartDate(activeBatchOrigStart)}
                title={`Reset to original date (${activeBatchOrigStart})`}
              >
                <RotateCcw size={13} /> Reset ({formatDateShort(activeBatchOrigStart)})
              </button>
            </div>
          </Row>
          <Row title="Preview date" desc="Simulate backlog behaviour on any date, for testing.">
            <div className="flex items-center gap-2">
              <input type="date" value={settings.previewDate || ''} onChange={e=>setPreviewDate(e.target.value)} className="field w-auto"/>
              {settings.previewDate && <button className="btn btn-ghost px-2 py-2 text-xs" onClick={()=>setPreviewDate('')}>Clear</button>}
            </div>
          </Row>
          <ToggleRow title="Auto-shift / cascade" desc="Move missed lectures to the next free study day." on={settings.autoShift} onClick={()=>setAutoShift(!settings.autoShift)}/>
          <ToggleRow
            title="Adaptive Phase Pacing"
            desc="Apply phase limits (2, 3, 4, 5) and auto-balancing. Off means the batch keeps its fixed daily pace (3 lectures a day or the original schedule)."
            on={adaptivePhasesOn}
            onClick={() => setAdaptivePhases(!adaptivePhasesOn)}
          />
          <ToggleRow
            title="Saturdays are off days"
            desc="Keep Saturdays free (5-day study week)."
            on={saturdayOn}
            onClick={() => setSaturdaysOff(!saturdayOn)}
          />
          <ToggleRow title="Sundays are off days" desc="Keep Sundays free." on={sundayOn} onClick={()=>setSundaysOff(!sundayOn)}/>
        </div>
      </section>

      <section className="card-surface p-5 md:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <SectionTitle
            icon={CalendarDays}
            title={`Holidays & Off Days — ${currentBatch.name}`}
            subtitle={`Per-holiday control for ${currentBatch.name} (${formatDateShort(settings.startDate || activeBatchOrigStart)} to ${formatDateShort(activeBatchOrigEnd)}).`}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={toggleAllBatchHolidays}
              className="btn btn-secondary px-3 py-2 text-xs"
            >
              {allBatchHolidaysOff ? 'Make all study days' : 'Make all off days'}
            </button>
          </div>
        </div>

        {/* Add custom off-date */}
        <div className="mt-4 p-3 rounded-xl bg-gray-50 dark:bg-white/[.02] border border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <span className="font-semibold text-gray-800 dark:text-gray-200">Add a custom off day</span>
            <p className="text-[10.5px] text-gray-400">Mark any date as a holiday for this batch.</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap min-w-0 max-w-full">
            <input
              type="date"
              value={customOffInput}
              onChange={e => setCustomOffInput(e.target.value)}
              className="field w-auto min-w-0 max-w-full text-xs py-1.5"
            />
            <button
              onClick={handleAddCustomOff}
              className="btn btn-primary px-3 py-1.5 text-xs flex items-center gap-1"
            >
              <Plus size={13} /> Add Date
            </button>
          </div>
        </div>

        {/* Holiday list grid */}
        {batchHolidays.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-3">
            {batchHolidays.map(h => {
              const off = (settings.offDays || []).includes(h.date);
              return (
                <div
                  key={h.date}
                  className={`flex items-center justify-between gap-2 p-3 rounded-xl border transition-all min-w-0 max-w-full ${
                    off
                      ? 'bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-800/30'
                      : 'bg-gray-50 dark:bg-white/[.03] border-gray-200 dark:border-white/10'
                  }`}
                >
                  <div className="min-w-0 flex-1 pr-2">
                    <div className="text-xs font-semibold truncate text-gray-900 dark:text-white">
                      {h.label ? `${formatDateShort(h.date)} (${h.label})` : formatDateShort(h.date)}
                    </div>
                    <div className="text-[10px] text-gray-400">
                      {off ? 'Off day' : 'Study day'}
                    </div>
                  </div>
                  <MiniSwitch on={off} onClick={() => toggleOffDay(h.date)} />
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-gray-400 mt-3 p-3 bg-gray-50 dark:bg-white/[.02] rounded-xl border border-gray-200 dark:border-white/10">
            No holiday in this batch date range. Add a custom off day above.
          </p>
        )}
      </section>

      <section className="card-surface p-5 md:p-6"><SectionTitle icon={Sparkles} title="Phase planning" subtitle="Auto chapters by default; manual date windows when you need them."/><div className="flex justify-end mt-4"><button onClick={resetPhaseRanges} className="btn btn-secondary px-3 py-2 text-xs"><RefreshCw size={13}/> Reset to Auto</button></div><div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">{['Phase 1','Phase 2','Phase 3','Phase 4'].map(p=>{const cur=settings.phaseRanges?.[p]||{start:'',end:''};return <div key={p} className="p-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-white/[.03]"><div className="text-xs font-bold mb-2">{p}</div><div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"><input type="date" value={cur.start} onChange={e=>updatePhase(p,'start',e.target.value,settings.phaseRanges,setPhaseRanges)} className="field text-xs w-full min-w-0"/><span className="text-[10px] text-gray-400">to</span><input type="date" value={cur.end} onChange={e=>updatePhase(p,'end',e.target.value,settings.phaseRanges,setPhaseRanges)} className="field text-xs w-full min-w-0"/></div></div>})}</div><p className="text-[10.5px] text-gray-400 mt-3">Daily caps remain Phase 1 = 2, Phase 2 = 3, Phase 3 = 4, Phase 4 = 5.</p></section>

      <section className="card-surface p-5 md:p-6"><SectionTitle icon={Palette} title="Appearance" subtitle="Quickly control the app surface without cluttering the sidebar."/><div className="mt-4"><ToggleRow title={theme==='dark'?'Dark mode':'Light mode'} desc="Theme is saved locally on this device." on={theme==='dark'} onClick={toggleTheme}/></div>
        <div className="mt-5 pt-5 border-t border-gray-100 dark:border-white/5">
          <button
            onClick={() => setInfo(ICON_INFO)}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-indigo-500 transition-colors"
          >
            <Star size={13} className="text-indigo-500" /> App icon
            <Info size={12} className="text-gray-400" />
          </button>
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {APP_ICONS.map((icon) => {
              const on = (appIcon || 'monogram') === icon.id
              return (
                <button
                  key={icon.id}
                  onClick={() => setAppIcon(icon.id)}
                  aria-pressed={on}
                  className={`group relative flex min-w-0 flex-col items-center gap-2.5 rounded-2xl border p-2.5 transition-colors ${
                    on
                      ? 'border-indigo-400 bg-indigo-500/10 dark:border-indigo-400 dark:bg-indigo-500/[.14]'
                      : 'border-gray-200 bg-gray-50/60 hover:border-indigo-300 dark:border-white/10 dark:bg-white/[.04] dark:hover:border-indigo-400/60'
                  }`}
                >
                  {on && <CheckCircle2 size={14} className="absolute right-2.5 top-2.5 text-indigo-500 dark:text-indigo-300" />}
                  <IconTile
                    id={icon.id}
                    alt={icon.label}
                    letter={icon.label.charAt(0)}
                    className="h-[72px] w-[72px] rounded-[20px] shadow-lg shadow-black/30 ring-1 ring-black/10 dark:ring-white/15"
                  />
                  <span className="text-[11.5px] font-semibold leading-none text-gray-700 dark:text-gray-100">{icon.label}</span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="mt-5 pt-5 border-t border-gray-100 dark:border-white/5">
          <button
            onClick={() => setInfo(SPLASH_INFO)}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-indigo-500 transition-colors"
          >
            <Sparkles size={13} className="text-indigo-500" /> Splash screen
            <Info size={12} className="text-gray-400" />
          </button>
          <div className="mt-3 grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(92px, 100%), 1fr))' }}>
            {APP_SPLASHES.map((sp) => {
              const on = (appSplash || 'embers') === sp.id
              return (
                <button
                  key={sp.id}
                  onClick={() => setAppSplash(sp.id)}
                  aria-pressed={on}
                  className={`group relative flex min-w-0 flex-col items-center gap-2.5 rounded-2xl border p-2.5 transition-colors ${
                    on
                      ? 'border-indigo-400 bg-indigo-500/10 dark:border-indigo-400 dark:bg-indigo-500/[.14]'
                      : 'border-gray-200 bg-gray-50/60 hover:border-indigo-300 dark:border-white/10 dark:bg-white/[.04] dark:hover:border-indigo-400/60'
                  }`}
                >
                  {on && <CheckCircle2 size={14} className="absolute right-2.5 top-2.5 text-indigo-500 dark:text-indigo-300" />}
                  <span
                    aria-hidden="true"
                    className="relative grid aspect-[76/124] w-full max-w-[92px] place-items-center overflow-hidden rounded-[12px] bg-cover bg-center ring-1 ring-black/15 dark:ring-white/15"
                    style={{ backgroundImage: `url(${sp.thumb})` }}
                  >
                    <span className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/30 to-black/80" />
                    <span className="relative flex flex-col items-center gap-[3px]">
                      <Crown className="h-[13px] w-[13px] text-amber-300 drop-shadow-[0_0_6px_rgba(226,58,74,.55)]" />
                      <span className="text-[9px] font-extrabold italic leading-none tracking-tight text-white">RANK<span className="text-red-500">UP</span></span>
                      <span className="mt-[3px] block h-[2px] w-[26px] overflow-hidden rounded-full bg-white/20">
                        <span className="block h-full w-2/3 rounded-full bg-gradient-to-r from-red-800 to-red-400" />
                      </span>
                    </span>
                  </span>
                  <span className="text-[11.5px] font-semibold leading-none text-gray-700 dark:text-gray-100">{sp.label}</span>
                </button>
              )
            })}
          </div>
          <p className="text-[10.5px] text-gray-400 mt-3">Shows the next time the app opens.</p>
        </div>
      </section>

      <section className="card-surface p-5 md:p-6" id="theme">
        <SectionTitle icon={Palette} title="Theme" subtitle="Pick a design for each page. Anything left on Default follows the app default." />
        <div className="mt-4">
          <div className="theme-picker-row">
            <span className="theme-picker-name">Default</span>
            <select
              className="theme-picker-select"
              value={designDefault || 'aurora'}
              onChange={(e) => setDesignDefault(e.target.value)}
              aria-label="Default design for every page"
            >
              {DESIGNS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          {PAGES.map((pg) => (
            <div className="theme-picker-row" key={pg.id}>
              <span className="theme-picker-name">{pg.name}</span>
              <select
                className="theme-picker-select"
                value={(designByPage && designByPage[pg.id]) || 'default'}
                onChange={(e) => setPageDesign(pg.id, e.target.value)}
                aria-label={`Design for ${pg.name}`}
              >
                <option value="default">Default</option>
                {DESIGNS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          ))}
        </div>
        <div className="theme-preview-grid">
          {DESIGNS.map((d) => (
            <div className="theme-preview" key={d.id}>
              <b>{d.name}</b>
              <span>{d.blurb}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card-surface p-5 md:p-6"><SectionTitle icon={RefreshCw} title="Updates" subtitle="Real release checks against the JEE Planner GitHub Releases feed."/><div className="mt-4 rounded-2xl border border-indigo-100 dark:border-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-500/[.06] p-4"><div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2 min-w-0"><Github size={16}/><span className="text-sm font-bold min-w-0 break-words">JEE Planner {APP_VERSION === 'dev' ? 'Development build' : `v${APP_VERSION}`}</span><span className="pill bg-slate-100 text-slate-700 dark:bg-slate-500/15 dark:text-slate-300">Plan data {planDataset} · {planLectures} lectures</span>{updateAvailable&&<span className="pill bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">Update available</span>}</div><p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">{updateAvailable ? 'A newer version is ready to install.' : 'You are on the newest version.'}</p><p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">Plan dataset: <b>{planDataset}</b> · {planLectures} lectures · {planItems} plan items{planMerged ? ` · ${planMerged} duplicate cop${planMerged === 1 ? 'y' : 'ies'} merged` : ''}</p>{latest&&<p className="text-[11px] text-gray-500 dark:text-gray-400 mt-2">Latest release: <b>{latest.tag_name}</b>{latest.published_at?` · ${new Date(latest.published_at).toLocaleDateString()}`:''}</p>}{lastChecked&&<p className="text-[10px] text-gray-400 mt-1">Last checked: {new Date(lastChecked).toLocaleString()}</p>}</div><div className="flex flex-wrap items-center gap-2"><button className="btn btn-secondary px-3 py-2 text-xs" disabled={checking} onClick={handleCheck}>{checking?<RefreshCw size={13} className="animate-spin"/>:<RefreshCw size={13}/>} Check now</button><a className="btn btn-secondary px-3 py-2 text-xs" href={latest?.html_url||RELEASES_URL} target="_blank" rel="noreferrer"><ExternalLink size={13}/> Releases</a><InAppUpdatePanel updater={updater} latest={latest} releasesUrl={latest?.html_url||RELEASES_URL}/></div></div>{checkError&&<div className="mt-3 flex items-center gap-2 text-xs text-red-600 dark:text-red-300"><AlertCircle size={14}/>{checkError}</div>}{updateAvailable&&<div className="mt-3 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={14}/> {updater.native?`Version ${latest?.tag_name||''} is ready - it downloads and installs in the app.`:'A newer GitHub release is available. Start the APK download here.'}</div>}</div><UpdateStorageRow updater={updater}/><div className="mt-4"><ToggleRow title="Automatic update checks" desc="Turn background/PWA update checks on or off here. Off means no periodic GitHub or service-worker checks." on={autoUpdates} onClick={toggleAutoUpdates}/></div></section>

      <section className="card-surface p-5 md:p-6"><SectionTitle icon={MonitorCog} title="Data & backup" subtitle="Keep a portable copy of progress and schedule settings."/><div className="flex flex-wrap items-center gap-2 mt-4"><button onClick={handleExport} className="btn btn-primary px-3.5 py-2.5 text-xs"><Download size={14}/> Download backup</button><label className="btn btn-secondary px-3.5 py-2.5 text-xs cursor-pointer"><Upload size={14}/> Restore backup<input type="file" accept="application/json,.json" className="hidden" onChange={handleImport}/></label>{backupMsg&&<span className="text-xs text-emerald-600 dark:text-emerald-400">{backupMsg}</span>}</div></section>
      <InfoSheet info={info} onClose={() => setInfo(null)} />
    </div>
  );
}

function SectionTitle({icon: Icon,title,subtitle}){return <div className="flex items-start gap-3"><div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 grid place-items-center"><Icon size={17}/></div><div><h2 className="text-sm font-bold text-gray-900 dark:text-white">{title}</h2><p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">{subtitle}</p></div></div>}
// Adaptive rows: no inline helper text - tap the row (or info icon) for a
// popup explaining the option; the switch toggles it directly. A row whose
// parent setting is OFF is dimmed and its switch disabled.
function AdaptiveRow({title,on,onToggle,onInfo,disabled}){
  return (
    <div className={`flex items-center justify-between gap-4 py-3 ${disabled?'opacity-50':''}`}>
      <button type="button" onClick={onInfo} className="flex items-center gap-1.5 text-left text-xs font-semibold text-gray-800 dark:text-gray-200 hover:text-indigo-500 dark:hover:text-indigo-300 transition-colors">
        {title}
        <Info size={12} className="text-gray-400 shrink-0" />
        {disabled && <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400">needs Adaptive plan</span>}
      </button>
      <MiniSwitch on={disabled?false:on} onClick={disabled?onInfo:onToggle}/>
    </div>
  );
}
function Row({title,desc,children}){return <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 py-3 border-b border-gray-100 dark:border-white/5 last:border-0"><div><div className="text-xs font-semibold">{title}</div><p className="text-[10.5px] text-gray-400 mt-0.5 max-w-2xl">{desc}</p></div>{children}</div>}
function ToggleRow({title,desc,on,onClick}){return <div className="flex items-center justify-between gap-4 py-3"><div><div className="text-xs font-semibold">{title}</div><p className="text-[10.5px] text-gray-400 mt-0.5">{desc}</p></div><MiniSwitch on={on} onClick={onClick}/></div>}
function MiniSwitch({on,onClick}){return <button type="button" aria-pressed={on} onClick={onClick} className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${on?'bg-indigo-600':'bg-gray-300 dark:bg-gray-600'}`}><span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on?'left-[22px]':'left-0.5'}`}/></button>}
function updatePhase(phase,key,value,current,setter){const next={...(current||{})};const row={...(next[phase]||{})};row[key]=value;if(!row.start&&!row.end)delete next[phase];else next[phase]=row;setter(Object.keys(next).length?next:null)}
