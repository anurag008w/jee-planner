import { useEffect, useRef, useState } from 'react';
import useStore from '../store/useStore';
import {
  Home, Calendar, List, BarChart3, Sunrise, Settings, Layers, MoreHorizontal,
  GraduationCap, Sparkles, BookOpen,
} from 'lucide-react';

// Five slots on the bar, not seven. At 130% text a tab is about 70px wide and
// the longest label ("Schedule") is 59px, so five fit and seven do not. Nothing
// is hidden: the rest live in the More sheet, which is a full menu, not an
// overflow of leftovers.
const primary = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'routine', label: 'Routine', icon: Sunrise },
  { id: 'schedule', label: 'Schedule', icon: List },
  { id: 'topics', label: 'Topics', icon: Layers },
];

const more = [
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'subjects', label: 'Subjects', icon: GraduationCap },
  { id: 'arena', label: 'Study Arena', icon: Sparkles },
  { id: 'chapters', label: 'Chapters', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function MobileNav() {
  const { currentPage, setPage } = useStore();
  const [moreOpen, setMoreOpen] = useState(false);
  const panelRef = useRef(null);
  const moreActive = more.some((i) => i.id === currentPage);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMoreOpen(false); };
    window.addEventListener('keydown', onKey);
    if (panelRef.current) panelRef.current.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const go = (id) => { setPage(id); setMoreOpen(false); };

  return (
    <>
      <nav
        aria-label="Primary"
        className="tabbar lg:hidden fixed bottom-0 left-0 right-0 z-40"
        style={moreOpen ? { display: 'none' } : undefined}
      >
        <div className="tabbar-inner">
          {primary.map((item) => {
            const Icon = item.icon;
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setPage(item.id)}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`tab-item ${active ? 'is-active' : ''}`}
              >
                <Icon size={21} strokeWidth={active ? 2.5 : 1.9} />
                <span className="tab-label">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More pages"
            aria-expanded={moreOpen ? 'true' : 'false'}
            aria-haspopup="dialog"
            className={`tab-item ${moreActive ? 'is-active' : ''}`}
          >
            <MoreHorizontal size={21} strokeWidth={moreActive ? 2.5 : 1.9} />
            <span className="tab-label">More</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMoreOpen(false)} />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="All pages"
            className="more-sheet"
            tabIndex={-1}
          >
            <p className="more-sheet-title">All pages</p>
            <div className="more-sheet-grid">
              {more.map((item) => {
                const Icon = item.icon;
                const active = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`more-item ${active ? 'is-active' : ''}`}
                  >
                    <Icon size={19} strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={() => setMoreOpen(false)} className="more-close">Close</button>
          </div>
        </div>
      )}
    </>
  );
}
