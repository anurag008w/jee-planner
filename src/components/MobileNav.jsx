import useStore from '../store/useStore';
import { Home, Calendar, List, GraduationCap, BarChart3, Sunrise } from 'lucide-react';

const items = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'routine', label: 'Routine', icon: Sunrise },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'schedule', label: 'Schedule', icon: List },
  { id: 'subjects', label: 'Subjects', icon: GraduationCap },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
];

export default function MobileNav() {
  const { currentPage, setPage } = useStore();

  return (
    <nav
      aria-label="Primary"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-elev)]/96 backdrop-blur-xl border-t border-[var(--line)]"
    >
      <div className="flex items-stretch justify-around px-1 pt-1.5 pb-[max(env(safe-area-inset-bottom),0.5rem)]">
        {items.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setPage(item.id)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-[3px] flex-1 min-w-0 h-[46px] rounded-[10px] transition-colors ${
                active ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'
              }`}
            >
              {active && <span className="absolute top-0 w-5 h-[2px] rounded-full bg-[var(--accent)]" />}
              <Icon size={19} strokeWidth={active ? 2.3 : 1.9} />
              <span className={`text-[10px] leading-none ${active ? 'font-semibold' : 'font-medium'}`}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
