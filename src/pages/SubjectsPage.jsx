import { useMemo } from 'react';
import useStore from '../store/useStore';
import { getSubjectColor, getSubjectMeta } from '../utils/helpers';
import { getChapterStrategy } from '../data/chapterStrategy';
import ProgressBar from '../components/ProgressBar';
import {
  ChevronRight, Atom, Calculator, FlaskConical, Dna, Leaf, Code, BookOpen, GraduationCap
} from 'lucide-react';

const getSubjectIcon = (name) => {
  const norm = (name || '').toLowerCase();
  if (norm.includes('physic')) return Atom;
  if (norm.includes('math')) return Calculator;
  if (norm.includes('chem')) return FlaskConical;
  if (norm.includes('bio') || norm.includes('zool')) return Dna;
  if (norm.includes('botan')) return Leaf;
  if (norm.includes('comp') || norm.includes('cs') || norm.includes('code')) return Code;
  if (norm.includes('eng') || norm.includes('lit')) return BookOpen;
  return GraduationCap;
};

export default function SubjectsPage() {
  const { lectures, completions, setPage } = useStore();
  const totalCompleted = Object.values(completions).filter(v => v === 'completed').length;
  const grandPct = Math.round((totalCompleted / Math.max(1, lectures.length)) * 100);

  const distinctSubjectNames = useMemo(() => {
    const list = [];
    const seen = new Set();
    lectures.forEach(l => {
      if (l.subject && !seen.has(l.subject)) {
        seen.add(l.subject);
        list.push(l.subject);
      }
    });
    return list.length > 0 ? list : ['Physics', 'Mathematics', 'Chemistry'];
  }, [lectures]);

  const openSubject = (name) => {
    localStorage.setItem('jee-planner-arena-subject', name);
    setPage('arena');
  };

  return (
    <div className="animate-fadeIn space-y-4">
      <div className="ui-head !mb-0">
        <div className="min-w-0">
          <h1 className="ui-title">Subjects</h1>
          <div className="ui-meta">
            <span>{distinctSubjectNames.join(' · ')}</span>
          </div>
        </div>
      </div>

      <div className="ui-metrics">
        <div className="ui-metric">
          <p className="k">Lectures</p>
          <p className="v">{lectures.length}</p>
          <p className="s">in this batch</p>
        </div>
        <div className="ui-metric" data-tone={grandPct > 0 ? 'ok' : undefined}>
          <p className="k">Completed</p>
          <p className="v">{grandPct}%</p>
          <p className="s tnum">{totalCompleted} done</p>
        </div>
        <div className="ui-metric">
          <p className="k">Remaining</p>
          <p className="v">{lectures.length - totalCompleted}</p>
          <p className="s">lectures left</p>
        </div>
        <div className="ui-metric">
          <p className="k">Subjects</p>
          <p className="v">{distinctSubjectNames.length}</p>
          <p className="s">with a plan</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {distinctSubjectNames.map((subjName) => {
          const meta = getSubjectMeta(subjName);
          const Icon = getSubjectIcon(subjName);
          const list = lectures.filter(l => l.subject === subjName);
          const total = list.length;
          const completed = list.filter(l => completions[l.id] === 'completed').length;
          const remaining = total - completed;
          const pct = Math.round((completed / Math.max(1, total)) * 100);
          const chapters = [...new Set(list.map(l => l.chapterName))];
          const completedChapters = chapters.filter(ch =>
            list.filter(l => l.chapterName === ch).every(l => completions[l.id] === 'completed')
          ).length;
          const next = [...list]
            .sort((a, b) => a.newStudyDate.localeCompare(b.newStudyDate))
            .find(l => completions[l.id] !== 'completed');
          const color = getSubjectColor(subjName);

          return (
            <button
              key={subjName}
              type="button"
              onClick={() => openSubject(subjName)}
              className="text-left card-surface overflow-hidden hover:border-[var(--line-strong)] transition-colors group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <div className="flex items-center gap-2.5 px-3.5 pt-3.5">
                <span className="w-8 h-8 rounded-[9px] grid place-items-center shrink-0" style={{ background: 'var(--surface-3)', color: meta.hex || 'var(--accent)' }}>
                  <Icon size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[13.5px] font-semibold text-[var(--text)] truncate">{subjName}</h3>
                  <p className="text-[10.5px] text-[var(--text-3)] tnum">{total} lectures · {chapters.length} chapters</p>
                </div>
                <span className="text-[13px] font-bold tnum" style={{ color: meta.hex || 'var(--accent)' }}>{pct}%</span>
              </div>
              <div className="px-3.5 mt-2.5">
                <div className="w-full h-1.5 rounded-full overflow-hidden bg-[var(--surface-3)]">
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: meta.hex || 'var(--accent)' }} />
                </div>
                <div className="flex items-center justify-between mt-1.5 text-[10.5px] text-[var(--text-3)] tnum">
                  <span>{completed}/{total} done</span>
                  <span>{remaining} left</span>
                </div>
              </div>
              <div className="mt-3 px-3.5 py-2.5 border-t border-[var(--line)] flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[.06em] text-[var(--text-3)] shrink-0">Now</span>
                <span className="text-[11.5px] text-[var(--text-2)] truncate flex-1">{next?.chapterName || 'All done'}</span>
                {next && (() => {
                  const st = getChapterStrategy(next.chapterName);
                  return st ? <span className="pill shrink-0">{st.label}</span> : null;
                })()}
                <ChevronRight size={13} className="text-[var(--text-3)] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
