import useStore from '../store/useStore';
import { Home, Calendar, List, BarChart3, Sunrise, Settings, Layers } from 'lucide-react';

const items = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'routine', label: 'Routine', icon: Sunrise },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'schedule', label: 'Schedule', icon: List },
  { id: 'topics', label: 'Topics', icon: Layers },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function MobileNav() {
  const { currentPage, setPage } = useStore();

  return (
    <nav
      aria-label="Primary"
      className="tabbar lg:hidden fixed bottom-0 left-0 right-0 z-40"
    >
      <div className="tabbar-inner">
        {items.map((item) => {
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
      </div>
    </nav>
  );
}
