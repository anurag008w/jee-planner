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
      <div className="flex items-stretch justify-around gap-0.5 px-2 pt-2 pb-[max(env(safe-area-inset-bottom),0.55rem)]">
        {items.map((item) => {
          const Icon = item.icon;
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setPage(item.id)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 flex-1 min-w-0 h-[54px] rounded-[14px] transition-colors ${
                active
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-3)] active:bg-[var(--surface-2)]'
              }`}
            >
              <Icon size={22} strokeWidth={active ? 2.4 : 1.9} />
              <span className={`text-[10.5px] leading-none tracking-[-0.01em] ${active ? 'font-bold' : 'font-medium'}`}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
