import { useEffect, useRef, useState } from 'react';
import useStore from './store/useStore';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import MobileNav from './components/MobileNav';
import SearchModal from './components/SearchModal';
import LectureModal from './components/LectureModal';
import LectureAdjustModal from './components/LectureAdjustModal';
import SyncModal from './components/SyncModal';
import BatchModal from './components/BatchModal';
import SetupWizard from './components/SetupWizard';
import { applyAppIcon } from './lib/appIcons';
import { resolveDesign } from './theme/designs';
import TodayPage from './pages/TodayPage';
import RoutinePage from './pages/RoutinePage';
import CalendarPage from './pages/CalendarPage';
import MasterSchedulePage from './pages/MasterSchedulePage';
import SubjectsPage from './pages/SubjectsPage';
import StudyArenaPage from './pages/StudyArenaPage';
import ChapterProgressPage from './pages/ChapterProgressPage';
import StatisticsPage from './pages/StatisticsPage';
import SettingsPage from './pages/SettingsPage';
import TopicsPage from './pages/TopicsPage';
import ClassicTodayPage from './legacy/TodayPageClassic';
import UndoToast from './components/UndoToast';

const pages = {
  today: TodayPage,
  routine: RoutinePage,
  calendar: CalendarPage,
  schedule: MasterSchedulePage,
  subjects: SubjectsPage,
  topics: TopicsPage,
  arena: StudyArenaPage,
  chemistry: StudyArenaPage,
  chapters: ChapterProgressPage,
  stats: StatisticsPage,
  settings: SettingsPage,
};

export default function App() {
  const { theme, searchOpen, selectedLecture, adjustLecture, setAdjustLecture, sidebarOpen, currentPage, syncOpen, batchModalOpen, setupDone, appIcon, designDefault, designByPage } = useStore();
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const promptedRef = useRef(false);

  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); }, [theme]);
  // Design language is resolved per page: a page override wins, otherwise the default.
  const design = resolveDesign(designByPage, designDefault, currentPage);
  useEffect(() => {
    document.documentElement.dataset.design = design;
    // Classic carries its own stylesheet; only fetched when a page uses it.
    if (design === 'classic') import('./classic.css');
  }, [design]);
  useEffect(() => { applyAppIcon(appIcon); }, [appIcon]);
  useEffect(() => { useStore.getState().recompute(); }, []);
  useEffect(() => {
    const toggle = () => setDesktopSidebarOpen(v => !v);
    window.addEventListener('jee-planner-toggle-desktop-sidebar', toggle);
    return () => window.removeEventListener('jee-planner-toggle-desktop-sidebar', toggle);
  }, []);
  useEffect(() => {
    if (promptedRef.current) return;
    promptedRef.current = true;
    const s = useStore.getState();
    if (s.sync?.token) {
      const t = setTimeout(() => useStore.getState().setSyncOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, []);

  const PageComponent = design === 'classic' && currentPage === 'today' ? ClassicTodayPage : pages[currentPage];
  const desktopOffset = desktopSidebarOpen ? 'lg:ml-[var(--sidebar-width)]' : 'lg:ml-0';

  return (
    <div className={`no-hscroll min-h-screen bg-[var(--bg)] transition-colors duration-300 ${theme === 'dark' ? 'dark' : ''}`}>
      <div className="flex min-h-screen">
        <Sidebar />
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 lg:hidden" onClick={() => useStore.getState().setSidebarOpen(false)}>
            <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px] animate-fadeIn" />
            <div className="absolute left-0 top-0 h-full w-[264px] bg-[var(--bg-elev)] shadow-[var(--sh-3)] animate-slideIn z-50"><Sidebar mobile /></div>
          </div>
        )}
        <div className={`flex-1 flex flex-col min-w-0 min-h-screen transition-[margin] duration-200 ${desktopOffset}`}>
          <Header />
          <main className="flex-1 px-4 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] md:px-6 lg:px-8 pt-4 max-w-[1280px] w-full mx-auto"><PageComponent /></main>
          <UndoToast />
        </div>
      </div>
      <MobileNav />
      {searchOpen && <SearchModal />}
      {selectedLecture && <LectureModal />}
      {adjustLecture && <LectureAdjustModal lecture={adjustLecture} onClose={() => setAdjustLecture(null)} />}
      {syncOpen && <SyncModal />}
      {batchModalOpen && <BatchModal />}
      {!setupDone && <SetupWizard />}
    </div>
  );
}
