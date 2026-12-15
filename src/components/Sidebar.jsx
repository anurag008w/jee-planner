import { useEffect, useState } from 'react';
import useStore from '../store/useStore';
import { iconUrl } from '../lib/appIcons';
import { formatDateShort } from '../utils/helpers';
import { Home, Calendar, BookOpen, GraduationCap, BarChart3, List, Settings2, Layers, Sunrise, Sparkles, ChevronsLeft } from 'lucide-react';

const groups = [
  {
    label: 'Plan',
    items: [
      { id: 'today', label: "Today", icon: Home },
      { id: 'routine', label: 'Routine', icon: Sunrise },
      { id: 'calendar', label: 'Calendar', icon: Calendar },
      { id: 'schedule', label: 'Schedule', icon: List },
    ],
  },
  {
    label: 'Study',
    items: [
      { id: 'subjects', label: 'Subjects', icon: GraduationCap },
      { id: 'arena', label: 'Study Arena', icon: Sparkles },
      { id: 'chapters', label: 'Chapters', icon: BookOpen },
      { id: 'topics', label: 'Topics', icon: Layers },
    ],
  },
  {
    label: 'Progress',
    items: [
      { id: 'stats', label: 'Statistics', icon: BarChart3 },
      { id: 'settings', label: 'Settings', icon: Settings2 },
    ],
  },
];

export default function Sidebar({ mobile }) {
  const {
    currentPage, setPage, setSidebarOpen,
    setBatchModalOpen, settings, dashboard, appIcon, batches, activeBatchId,
  } = useStore();
  const [desktopVisible, setDesktopVisible] = useState(true);

  const startDate = settings?.startDate || dashboard?.startDate || '2026-09-11';
  const endDate = dashboard?.endDate || '2026-12-25';
  const batchName = batches?.[activeBatchId]?.name || 'JEE Master 2026';

  useEffect(() => {
    const toggle = () => setDesktopVisible((v) => !v);
    window.addEventListener('jee-planner-toggle-desktop-sidebar', toggle);
    return () => window.removeEventListener('jee-planner-toggle-desktop-sidebar', toggle);
  }, []);

  return (
    <aside
      className={`${mobile ? 'flex' : desktopVisible ? 'hidden lg:flex' : 'hidden'} fixed top-0 left-0 h-screen w-[var(--sidebar-width)] flex-col bg-[var(--bg-elev)] border-r border-[var(--line)] z-50`}
    >
      <div className="h-[var(--header-h)] px-4 flex items-center gap-2.5 border-b border-[var(--line)]">
        <img src={iconUrl(appIcon, 192)} alt="" className="w-7 h-7 rounded-[9px] shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-[var(--text)] leading-tight truncate">RankUp</p>
          <p className="text-[10.5px] text-[var(--text-3)] leading-tight">Study OS</p>
        </div>
        {!mobile && (
          <button
            onClick={() => window.dispatchEvent(new Event('jee-planner-toggle-desktop-sidebar'))}
            className="btn-icon !w-7 !h-7"
            aria-label="Hide sidebar"
            title="Hide sidebar"
          >
            <ChevronsLeft size={15} />
          </button>
        )}
      </div>

      <button
        onClick={() => { setBatchModalOpen(true); if (mobile) setSidebarOpen(false); }}
        className="mx-3 mt-3 flex items-center gap-2 h-9 px-2.5 rounded-[10px] border border-[var(--line)] hover:border-[var(--line-strong)] transition-colors text-left"
        title="Switch or manage batches"
      >
        <Layers size={14} className="text-[var(--accent)] shrink-0" />
        <span className="flex-1 min-w-0 text-[12px] font-semibold text-[var(--text)] truncate">{batchName}</span>
        <span className="text-[10px] text-[var(--text-3)]">Switch</span>
      </button>

      <nav className="flex-1 px-3 pt-4 pb-3 overflow-y-auto scrollbar-thin" aria-label="Pages">
        {groups.map((group) => (
          <div key={group.label} className="mb-4">
            <p className="px-2.5 mb-1.5 text-[9.5px] font-bold tracking-[.09em] uppercase text-[var(--text-3)]">{group.label}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = currentPage === item.id || (item.id === 'arena' && currentPage === 'chemistry');
                return (
                  <button
                    key={item.id}
                    onClick={() => { setPage(item.id); if (mobile) setSidebarOpen(false); }}
                    aria-current={active ? 'page' : undefined}
                    className={`relative w-full flex items-center gap-2.5 h-[34px] px-2.5 rounded-[9px] text-[12.5px] transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] font-semibold'
                        : 'text-[var(--text-2)] font-medium hover:bg-[var(--surface-3)] hover:text-[var(--text)]'
                    }`}
                  >
                    {active && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[2px] h-4 rounded-full bg-[var(--accent)]" />}
                    <Icon size={15.5} strokeWidth={active ? 2.2 : 1.9} className="shrink-0" />
                    <span className="flex-1 text-left truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-3 py-3 border-t border-[var(--line)]">
        <p className="px-2.5 text-[10.5px] text-[var(--text-3)] tnum">
          {formatDateShort(startDate)} — {formatDateShort(endDate)}
        </p>
      </div>
    </aside>
  );
}
