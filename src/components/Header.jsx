import { useEffect, useRef, useState } from 'react';
import useStore from '../store/useStore';
import { Search, Menu, Moon, Sun, Layers, ArrowDownUp, MoreHorizontal, Settings2, BarChart3, BookOpen, Sparkles } from 'lucide-react';
import { getToday, formatDateFull } from '../utils/helpers';

const shortTitles = {
  today: 'Today',
  routine: 'Routine',
  calendar: 'Calendar',
  schedule: 'Schedule',
  subjects: 'Subjects',
  arena: 'Arena',
  chemistry: 'Arena',
  chapters: 'Chapters',
  topics: 'Topics',
  stats: 'Stats',
  settings: 'Settings',
};

const pageTitles = {
  today: "Today's Plan",
  routine: 'Daily Routine',
  calendar: 'Calendar',
  schedule: 'Master Schedule',
  subjects: 'Subjects',
  arena: 'Study Arena',
  chemistry: 'Study Arena',
  chapters: 'Chapter Progress',
  topics: 'Topics',
  stats: 'Statistics',
  settings: 'Settings',
};

export default function Header() {
  const {
    theme, toggleTheme, setSearchOpen, setSidebarOpen, sidebarOpen,
    currentPage, setPage, lectures, completions, sync, batches, activeBatchId,
    setBatchModalOpen, setSyncOpen,
  } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const today = getToday();
  const currentBatch = batches?.[activeBatchId] || { name: 'JEE Master 2026' };
  const done = Object.values(completions).filter((v) => v === 'completed').length;
  const total = lectures.length;
  const pct = total ? Math.round((done / Math.max(1, total)) * 100) : 0;

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menuOpen]);

  const handleMenu = () => {
    if (window.matchMedia('(min-width: 1024px)').matches) window.dispatchEvent(new Event('jee-planner-toggle-desktop-sidebar'));
    else setSidebarOpen(!sidebarOpen);
  };

  const go = (id) => { setPage(id); setMenuOpen(false); };

  return (
    <header className="sticky top-0 z-30 bg-[var(--bg-elev)]/92 backdrop-blur-xl border-b border-[var(--line)]">
      <div className="px-4 md:px-6 lg:px-8 xl:px-10 h-[var(--header-h)] flex items-center gap-2.5">
        <button onClick={handleMenu} aria-label="Toggle navigation" className="btn-icon -ml-1.5 lg:hidden">
          <Menu size={19} />
        </button>

        <div className="min-w-0 flex-1 flex items-baseline gap-2.5">
          <h2 className="text-[13.5px] sm:text-[14px] font-semibold text-[var(--text)] truncate">
            <span className="sm:hidden">{shortTitles[currentPage] || pageTitles[currentPage] || 'RankUp'}</span>
            <span className="hidden sm:inline">{pageTitles[currentPage] || 'RankUp'}</span>
          </h2>
          <span className="hidden xl:block text-[11.5px] text-[var(--text-3)] truncate">{formatDateFull(today)}</span>
        </div>

        <button
          onClick={() => setBatchModalOpen(true)}
          className="hidden sm:flex items-center gap-1.5 h-8 pl-2 pr-2.5 rounded-[10px] border border-[var(--line)] text-[11.5px] font-semibold text-[var(--text-2)] hover:border-[var(--line-strong)] hover:text-[var(--text)] transition-colors max-w-[180px]"
          title={`Active batch: ${currentBatch.name}`}
        >
          <Layers size={13} className="text-[var(--accent)] shrink-0" />
          <span className="truncate">{currentBatch.name}</span>
        </button>

        <button
          onClick={() => setPage('stats')}
          className="hidden md:flex items-center gap-2 h-8 px-2.5 rounded-[10px] hover:bg-[var(--surface-3)] transition-colors"
          title="Overall progress"
          aria-label={`Overall progress ${pct} percent`}
        >
          <span className="w-14 h-1 rounded-full bg-[var(--surface-3)] overflow-hidden">
            <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
          </span>
          <span className="text-[11.5px] font-semibold text-[var(--text-2)] tnum">{done}/{total}</span>
        </button>

        <button onClick={() => setSearchOpen(true)} aria-label="Search lectures" className="btn-icon">
          <Search size={18} />
        </button>

        <button
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="btn-icon"
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="More"
            aria-expanded={menuOpen}
            className="btn-icon"
          >
            <MoreHorizontal size={18} />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-[42px] w-[216px] rounded-[var(--r)] border border-[var(--line)] bg-[var(--bg-elev)] shadow-[var(--sh-3)] p-1.5 z-50 animate-scaleIn">
              <button onClick={() => { setSyncOpen(true); setMenuOpen(false); }} className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-[8px] text-[12.5px] font-medium text-[var(--text-2)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]">
                <ArrowDownUp size={15} />
                <span className="flex-1 text-left">Sync</span>
                {sync?.token ? <span className="w-1.5 h-1.5 rounded-full bg-[var(--ok)]" /> : null}
              </button>
              <button onClick={() => { setBatchModalOpen(true); setMenuOpen(false); }} className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-[8px] text-[12.5px] font-medium text-[var(--text-2)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]">
                <Layers size={15} />
                <span className="flex-1 text-left">Manage batches</span>
              </button>
              <div className="my-1 h-px bg-[var(--line)]" />
              {[
                { id: 'arena', label: 'Study Arena', icon: Sparkles },
                { id: 'chapters', label: 'Chapter progress', icon: BookOpen },
                { id: 'stats', label: 'Statistics', icon: BarChart3 },
                { id: 'settings', label: 'Settings', icon: Settings2 },
              ].map(({ id, label, icon: Icon }) => (
                <button key={id} onClick={() => go(id)} className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-[8px] text-[12.5px] font-medium text-[var(--text-2)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]">
                  <Icon size={15} />
                  <span className="flex-1 text-left">{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
