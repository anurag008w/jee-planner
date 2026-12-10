import { useMemo, useState } from 'react';
import useStore from '../store/useStore';
import LectureCard from '../components/LectureCard';
import LectureAdjustModal from '../components/LectureAdjustModal';
import OffDayCatchUp from '../components/OffDayCatchUp';
import ProgressBar from '../components/ProgressBar';
import { getToday, formatDateFull, getGreeting, formatDateShort, getSubjectColor } from '../utils/helpers';
import { ChevronRight, CheckCircle2, Sun, Moon, Sunset, PartyPopper } from 'lucide-react';

export default function TodayPage() {
  const { lectures, completions, schedule, settings, setPage } = useStore();
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [adjustLecture, setAdjustLecture] = useState(null);

  const today = schedule.today;
  const todayPlan = (schedule.dayMap && schedule.dayMap[today]) || [];
  const backlog = schedule.backlogList || [];
  const isOffDay = settings.offDays.includes(today);
  const isSunday = new Date(today).getDay() === 0;
  const todayCompleted = todayPlan.filter((l) => completions[l.id] === 'completed').length;
  const totalCompleted = Object.values(completions).filter((v) => v === 'completed').length;
  const totalLectures = lectures.length;
  const remaining = totalLectures - totalCompleted;
  const overallPercent = totalLectures ? Math.round((totalCompleted / totalLectures) * 100) : 0;
  const todayPercent = todayPlan.length ? Math.round((todayCompleted / todayPlan.length) * 100) : 0;

  const subjects = useMemo(() => {
    const names = [...new Set(lectures.map((l) => l.subject).filter(Boolean))];
    const list = names.length ? names : ['Physics', 'Mathematics', 'Chemistry'];
    return list.map((name) => {
      const rows = lectures.filter((l) => l.subject === name);
      const done = rows.filter((l) => completions[l.id] === 'completed').length;
      return { name, total: rows.length, completed: done, pct: rows.length ? Math.round((done / rows.length) * 100) : 0, color: getSubjectColor(name).hex || 'var(--accent)' };
    });
  }, [lectures, completions]);

  const futureDates = Object.keys(schedule.dayMap || {}).filter((d) => d > today).sort();
  const tomorrow = futureDates[0] || '';
  const tomorrowLectures = tomorrow ? (schedule.dayMap[tomorrow] || []) : [];
  const currentPhase = todayPlan.length > 0 ? todayPlan[0].phase : 'Phase 4';
  const hour = new Date().getHours();
  const GreetingIcon = hour < 12 ? Sun : hour < 17 ? Sunset : Moon;
  const isPreviewing = settings.previewDate && settings.previewDate !== getToday();
  const backlogInToday = todayPlan.filter((l) => l.isBacklog).length;

  return (
    <div className="space-y-5 pb-4">
      <div className="ui-head ui-hero animate-fadeIn">
        <div className="min-w-0">
          <h1 className="ui-title flex items-center gap-2">
            <GreetingIcon size={22} className="ui-hero-icon shrink-0" />
            <span className="truncate">{getGreeting()}</span>
          </h1>
          <div className="ui-meta">
            <span>{formatDateFull(today)}</span>
            <span className="w-1 h-1 rounded-full bg-[var(--text-3)]" />
            <span>{currentPhase}</span>
            {isOffDay && (
              <span className="pill !bg-[var(--warn-soft)] !text-[var(--warn)]">
                {isSunday ? 'Sunday off' : 'Off day'}
              </span>
            )}
            {isPreviewing && (
              <span className="pill !bg-[var(--warn-soft)] !text-[var(--warn)]">Preview · {formatDateShort(getToday())}</span>
            )}
          </div>
        </div>
        {todayPlan.length > 0 && (
          <div className="hero-ring-row flex items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block">
              <p className="text-[10.5px] text-[var(--text-3)] tnum leading-none">{todayCompleted}/{todayPlan.length} done</p>
            </div>
            <p className="hero-done sm:hidden text-[12px] font-semibold text-[var(--text-2)] tnum leading-none">
              {todayCompleted}<span className="text-[var(--text-3)] font-medium">/{todayPlan.length} done</span>
            </p>
            <span className="relative grid place-items-center">
            <svg viewBox="0 0 36 36" className="w-12 h-12 -rotate-90 ui-ring">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--surface-3)" strokeWidth="3" />
              <circle
                cx="18" cy="18" r="15.5" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 15.5}`}
                strokeDashoffset={`${2 * Math.PI * 15.5 * (1 - todayPercent / 100)}`}
                className="transition-all duration-500"
              />
            </svg>
              <span className="hero-ring-pct tnum">{todayPercent}%</span>
            </span>
          </div>
        )}
        {todayPlan.length > 0 && (
          <div className="ui-hero-bar">
            <div className="ui-hero-track">
              <div className="ui-hero-fill" style={{ width: `${todayPercent}%` }} />
            </div>
          </div>
        )}
      </div>

      <div className="ui-metrics animate-fadeIn">
        <div className="ui-metric">
          <p className="k">Today</p>
          <p className="v">{isOffDay ? 'Off' : todayPlan.length ? `${todayPlan.length}` : '—'}</p>
          <p className="s">{isOffDay ? (isSunday ? 'Sunday' : 'Holiday') : todayPlan.length ? `lecture${todayPlan.length > 1 ? 's' : ''} planned` : 'nothing planned'}</p>
        </div>
        <div className="ui-metric" data-tone={overallPercent > 0 ? 'ok' : undefined}>
          <p className="k">Overall</p>
          <p className="v">{overallPercent}%</p>
          <p className="s tnum">{totalCompleted}/{totalLectures} lectures</p>
        </div>
        <div className="ui-metric" data-tone={backlog.length > 0 ? 'bad' : undefined}>
          <p className="k">Backlog</p>
          <p className="v">{backlog.length}</p>
          <p className="s">{schedule.missedDates?.length || 0} missed day{(schedule.missedDates?.length || 0) === 1 ? '' : 's'}</p>
        </div>
        <div className="ui-metric">
          <p className="k">Finish by</p>
          <p className="v">{schedule.estimatedEndDate ? formatDateShort(schedule.estimatedEndDate) : '—'}</p>
          <p className="s">at current pace</p>
        </div>
      </div>

      {isOffDay && (
        <div className="card-surface p-4 animate-fadeIn">
          <div className="flex items-center gap-2 mb-3">
            <PartyPopper size={15} className="text-[var(--warn)]" />
            <h3 className="text-[13.5px] font-semibold text-[var(--text)]">{isSunday ? 'Sunday off' : 'Off day'}</h3>
            <span className="text-[11.5px] text-[var(--text-3)] ml-auto">Backlog clear karna ho toh</span>
          </div>
          <OffDayCatchUp date={today} compact />
        </div>
      )}

      {!isOffDay && todayPlan.length > 0 && (
        <section className="animate-fadeIn">
          <div className="flex items-center gap-2 mb-2.5">
            <h2 className="text-[13.5px] font-semibold text-[var(--text)]">Today</h2>
            <span className="pill tnum">{todayPlan.length} lectures</span>
            {backlogInToday > 0 && <span className="pill !bg-[var(--bad-soft)] !text-[var(--bad)] tnum">{backlogInToday} backlog</span>}
            <button onClick={() => setPage('routine')} className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--text-3)] hover:text-[var(--accent)] transition-colors">
              Day plan
              <ChevronRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {todayPlan.map((lecture) => (
              <LectureCard key={lecture.id} lecture={lecture} showTimeline onAdjust={(l) => setAdjustLecture(l)} />
            ))}
          </div>
        </section>
      )}

      {!isOffDay && todayPlan.length === 0 && (
        <div className="card-surface ui-empty animate-fadeIn">
          <div className="ic"><CheckCircle2 size={20} /></div>
          <p className="text-[13.5px] font-semibold text-[var(--text)]">Nothing scheduled today</p>
          <p className="text-[12px] mt-1">
            {backlog.length > 0 ? `${backlog.length} backlog lectures pending` : 'Plan ke hisaab se on-track'}
          </p>
        </div>
      )}

      {backlog.length > 0 && (
        <div className="card-surface overflow-hidden animate-fadeIn">
          <button
            onClick={() => setBacklogOpen((o) => !o)}
            aria-expanded={backlogOpen}
            className="w-full flex items-center gap-2.5 px-3.5 h-12 text-left hover:bg-[var(--surface-2)] transition-colors"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--bad)] shrink-0" />
            <span className="text-[13px] font-semibold text-[var(--text)]">Backlog</span>
            <span className="text-[11.5px] text-[var(--text-3)] tnum">{backlog.length}</span>
            <ChevronRight size={15} className={`ml-auto text-[var(--text-3)] transition-transform ${backlogOpen ? 'rotate-90' : ''}`} />
          </button>
          <div className={`grid transition-all duration-200 ${backlogOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="overflow-hidden">
              <div className="px-2.5 pb-2.5 pt-0.5 space-y-1.5 border-t border-[var(--line)]">
                {backlog.map((l) => (
                  <LectureCard key={l.id} lecture={{ ...l, isBacklog: true }} compact showDate onAdjust={(lec) => setAdjustLecture(lec)} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tomorrowLectures.length > 0 && (
        <section className="animate-fadeIn">
          <div className="flex items-center gap-2 mb-2.5">
            <h2 className="text-[13.5px] font-semibold text-[var(--text)]">Next up</h2>
            <span className="text-[11.5px] text-[var(--text-3)]">{formatDateShort(tomorrow)}</span>
            <button onClick={() => setPage('schedule')} className="ml-auto inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--text-3)] hover:text-[var(--accent)] transition-colors">
              Full schedule
              <ChevronRight size={12} />
            </button>
          </div>
          <div className="space-y-1.5">
            {tomorrowLectures.slice(0, 3).map((l) => (
              <LectureCard key={l.id} lecture={l} compact onAdjust={(lec) => setAdjustLecture(lec)} />
            ))}
          </div>
        </section>
      )}

      <section className="card-surface p-4 animate-fadeIn">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-[13.5px] font-semibold text-[var(--text)]">Progress</h2>
          <span className="text-[12px] font-semibold text-[var(--text-2)] tnum">{overallPercent}%</span>
        </div>
        <ProgressBar value={overallPercent} size="lg" />
        <p className="mt-2 text-[11px] text-[var(--text-3)] tnum">{totalCompleted} done · {remaining} left</p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {subjects.map((s) => (
            <div key={s.name} className="min-w-0">
              <div className="flex items-baseline justify-between gap-2 mb-1">
                <span className="text-[11.5px] font-medium text-[var(--text-2)] truncate">{s.name}</span>
                <span className="text-[10.5px] text-[var(--text-3)] tnum shrink-0">{s.completed}/{s.total}</span>
              </div>
              <div className="h-1 rounded-full bg-[var(--surface-3)] overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${s.pct}%`, background: s.color }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {adjustLecture && (
        <LectureAdjustModal lecture={adjustLecture} onClose={() => setAdjustLecture(null)} />
      )}
    </div>
  );
}
