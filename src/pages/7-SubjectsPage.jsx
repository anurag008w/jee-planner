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
  const { lectures, completions, setPage, chapterProgress } = useStore();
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

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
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
              className="subj-card text-left card-surface overflow-hidden hover:border-[var(--line-strong)] transition-colors group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <div className="flex items-start gap-4 px-4 pt-4">
                <span className="subj-ring shrink-0" style={{ '--p': pct, '--c': meta.hex || 'var(--accent)' }}>
                  <b>{pct}%</b>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-[7px] grid place-items-center shrink-0" style={{ background: 'var(--surface-3)', color: meta.hex || 'var(--accent)' }}>
                      <Icon size={13} />
                    </span>
                    <h3 className="text-[15px] font-semibold text-[var(--text)] truncate">{subjName}</h3>
                  </div>
                  <p className="text-[10.5px] text-[var(--text-3)] tnum mt-1">
                    {total} lectures · {chapters.length} with lectures · {Math.max(chapters.length, (chapterProgress || []).filter((cp) => cp.subject === subjName).length)} chapters
                  </p>
                  <div className="flex items-center gap-3.5 mt-2 text-[11px] tnum text-[var(--text-3)]">
                    <span><b className="text-[var(--text)] font-bold">{completed}</b> done</span>
                    <span><b className="text-[var(--text)] font-bold">{remaining}</b> left</span>
                    <span><b className="text-[var(--text)] font-bold">{completedChapters}</b>/{chapters.length} chapters</span>
                  </div>
                </div>
              </div>
              {chapters.some((ch) => list.some((l) => l.chapterName === ch && completions[l.id] === 'completed')) && (
              <div className="px-4 mt-3.5">
                <div className="subj-spine">
                  {chapters.map((ch) => {
                    const chList = list.filter((l) => l.chapterName === ch);
                    const chDone = chList.filter((l) => completions[l.id] === 'completed').length;
                    const f = chDone / Math.max(1, chList.length);
                    return (
                      <span
                        key={ch}
                        className="subj-spine-seg"
                        data-f={f === 1 ? 'full' : f > 0 ? 'part' : 'none'}
                        style={{ '--c': meta.hex || 'var(--accent)' }}
                        title={`${ch} · ${chDone}/${chList.length}`}
                      />
                    );
                  })}
                </div>
              </div>
              )}
              <div className="mt-3 px-4 py-3 border-t border-[var(--line)] flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[.06em] text-[var(--text-3)] shrink-0">Now</span>
                <span className="text-[11.5px] text-[var(--text-2)] truncate flex-1">{next?.chapterName || 'All done'}</span>
                {next && (() => {
                  const st = getChapterStrategy(next.chapterName);
                  if (!st) return null;
                  const words = st.label === 'FULL' ? 'Full lectures' : st.label === 'ONE SHOT' ? 'One shot' : st.label;
                  return <span className="text-[10.5px] font-semibold text-[var(--text-3)] shrink-0">{words}</span>;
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
