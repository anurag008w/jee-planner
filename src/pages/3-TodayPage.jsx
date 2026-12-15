import { useMemo, useState } from 'react';
import useStore from '../store/useStore';
import LectureCard from '../components/LectureCard';
import LectureAdjustModal from '../components/LectureAdjustModal';
import OffDayCatchUp from '../components/OffDayCatchUp';
import ProgressBar from '../components/ProgressBar';
import { getToday, formatDateFull, getGreeting, formatDateShort, getSubjectColor } from '../utils/helpers';
import { computePace } from '../store/pace';
import { buildExtras } from '../store/extras';
import { dayCountLabel, dayCountPhrase } from '../utils/dayCount';
import { resolveDesign } from '../theme/designs';
import { lectureHeadline, lectureSource, lectureChips } from '../lib/lectureTitle';
import { ChevronRight, CheckCircle2, Sun, Moon, Sunset, PartyPopper } from 'lucide-react';

export default function TodayPage() {
  const { lectures, completions, schedule, settings, setPage, markAttended, setPreviewDate } = useStore();
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [adjustLecture, setAdjustLecture] = useState(null);

  const today = schedule.today;
  const todayPlan = (schedule.dayMap && schedule.dayMap[today]) || [];
  const backlog = schedule.backlogList || [];
  const isOffDay = (settings?.offDays || []).includes(today);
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
  // A plan that has not started yet is not "today". Its first day is still in
  // the future, so the page says when it starts and dates the day after it,
  // instead of calling the first day of the plan "Tomorrow" and implying the
  // student is already behind.
  const planDays = Object.keys(schedule.dayMap || {})
    .filter((d) => (schedule.dayMap[d] || []).length > 0)
    .sort();
  const planStart = planDays[0] || '';
  const preStart = !!planStart && planStart > today;
  const startLectures = preStart ? (schedule.dayMap[planStart] || []) : [];
  const dayAfter = preStart ? (planDays[1] || '') : '';
  const dayAfterLectures = dayAfter ? (schedule.dayMap[dayAfter] || []) : [];
  const weekdayShort = (d) => {
    const dt = new Date(`${d}T00:00:00`);
    return Number.isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('en-GB', { weekday: 'short' });
  };
  const currentPhase = todayPlan.length > 0 ? todayPlan[0].phase : 'Phase 4';
  const hour = new Date().getHours();
  const GreetingIcon = hour < 12 ? Sun : hour < 17 ? Sunset : Moon;
  const isPreviewing = settings.previewDate && settings.previewDate !== getToday();
  const backlogInToday = todayPlan.filter((l) => l.isBacklog).length;

  // Sunday mock papers and the 7:30-9:00 revision block: scheduled items, not lectures.
  const todayExtras = useMemo(() => {
    const all = buildExtras(schedule.dayMap, settings);
    return (all.byDate && all.byDate[today]) || [];
  }, [schedule.dayMap, settings, today]);

  const nextLecture = todayPlan.find((l) => (completions[l.id] || 'not_started') !== 'completed') || null;
  const designDefault = useStore((st) => st.designDefault);
  const designByPage = useStore((st) => st.designByPage);
  const lectureTitles = useStore((st) => st.lectureTitles) || {};
  const design = resolveDesign(designByPage, designDefault, 'today');
  const pace = computePace(lectures, completions, schedule, settings);
  const daysLeft = pace.daysLeft;
  const paceNeeded = remaining === 0 ? '0.0' : pace.requiredPace.toFixed(1);

  return (
    <div className="td-page animate-fadeIn">
      {isPreviewing && (
        <div className="td-preview-bar">
          <span className="td-preview-text">
            Previewing {formatDateShort(settings.previewDate)}. Nothing you mark here counts for {formatDateShort(getToday())}.
          </span>
          <button type="button" className="td-preview-clear" onClick={() => setPreviewDate('')}>Clear</button>
        </div>
      )}
      <header className="td-greet">
        <div className="min-w-0">
          <h1 className="td-hello">
            <GreetingIcon size={18} className="td-hello-icon" />
            {getGreeting()}
          </h1>
          <p className="td-sub">
            {formatDateFull(today)}
            <span className="td-dot" />
            {currentPhase}
            {isOffDay && <span className="td-tag">{isSunday ? 'Sunday off' : 'Off day'}</span>}
          </p>
        </div>
        {todayPlan.length > 0 && (
          <div className="td-today-count">
            <span className="tnum td-today-num">{todayCompleted}<span>/{todayPlan.length}</span></span>
            <span className="td-today-label">done today</span>
          </div>
        )}
      </header>

            <div className="td-col-rail">
{!isOffDay && nextLecture && (
        <section className="td-next" style={{ '--subj': getSubjectColor(nextLecture.subject).hex || 'var(--accent)' }}>
          <p className="td-next-eyebrow">
            {nextLecture.subject}{nextLecture.chapter ? ` · ${nextLecture.chapter}` : ''}
          </p>
          <div className="td-next-top">
            <span className="td-kicker">Next up</span>
            <span className="td-next-lecture tnum">Lecture {nextLecture.lectureNumber}</span>
          </div>
          <p className="td-next-subject">
            <span className="td-next-subjdot" />
            {nextLecture.subject}
            {nextLecture.chapter && <span className="td-next-branch">{nextLecture.chapter}</span>}
          </p>
          <h2 className="td-next-title">{lectureHeadline(nextLecture, lectureTitles[nextLecture.id])}</h2>
          <p className="td-next-meta">
            <span className="td-next-fac">{lectureSource(nextLecture)}</span>
            {nextLecture.isBacklog && <span className="td-next-late">Overdue</span>}
          </p>
          {lectureChips(nextLecture).length > 0 && (
            <div className="td-next-chips">
              {lectureChips(nextLecture).map((c) => (
                <span key={c.kind} className={`td-chip td-chip-${c.kind}`}>{c.label}</span>
              ))}
            </div>
          )}
          {nextLecture.isBacklog && (
            <p className="td-next-tag">
              Overdue{nextLecture.lectureNumber ? ` · Lecture ${nextLecture.lectureNumber}` : ''}
            </p>
          )}
          <div className="td-next-actions">
            <button onClick={() => useStore.getState().setSelectedLecture(nextLecture)} className="td-next-open">
              Open lecture
              <ChevronRight size={15} />
            </button>
            <button
              onClick={() => useStore.getState().toggleComplete(nextLecture.id)}
              className="td-next-done"
              aria-label={`Mark ${nextLecture.chapter} as done`}
            >
              <CheckCircle2 size={18} />
            </button>
          </div>
        </section>
      )}

      {!isOffDay && !nextLecture && todayPlan.length > 0 && todayCompleted === todayPlan.length && (
        <section className="td-next td-complete" style={{ '--subj': (tomorrowLectures[0] && getSubjectColor(tomorrowLectures[0].subject).hex) || 'var(--ok)' }}>
          <p className="td-next-eyebrow">
            {tomorrow ? formatDateShort(tomorrow) : 'Tomorrow'}
            {tomorrowLectures.length > 0 ? ` · ${dayCountLabel(tomorrowLectures)}` : ' · nothing scheduled'}
          </p>
          <div className="td-next-top">
            <span className="td-kicker">Day complete</span>
            <span className="td-next-lecture tnum">{todayCompleted} of {todayPlan.length}</span>
          </div>
          {tomorrowLectures[0] ? (
            <>
              <p className="td-next-subject">
                <span className="td-next-subjdot" />
                {tomorrowLectures[0].subject}
                {tomorrowLectures[0].chapter && <span className="td-next-branch">{tomorrowLectures[0].chapter}</span>}
              </p>
              <h2 className="td-next-title">{lectureHeadline(tomorrowLectures[0], lectureTitles[tomorrowLectures[0].id])}</h2>
              <p className="td-next-meta">
                <span className="td-next-fac">{lectureSource(tomorrowLectures[0])}</span>
                <span className="td-next-when">{tomorrow ? formatDateShort(tomorrow) : 'Tomorrow'} · {tomorrowLectures.length} lecture{tomorrowLectures.length > 1 ? 's' : ''}</span>
              </p>
            </>
          ) : (
            <>
              <p className="td-next-subject">
                <span className="td-next-subjdot" />
                Nothing on the plan
              </p>
              <h2 className="td-next-title">Nothing scheduled tomorrow</h2>
              <p className="td-next-meta">
                <span className="td-next-fac">Tomorrow is clear</span>
              </p>
            </>
          )}
          <p className="td-next-tag td-next-cleartag">All {todayPlan.length} marked today</p>
          <div className="td-next-actions">
            <button onClick={() => setPage('schedule')} className="td-next-open">
              Tomorrow&apos;s plan
              <ChevronRight size={15} />
            </button>
          </div>
        </section>
      )}

      {isOffDay && (
        <section className="td-panel td-offday">
          <div className="td-panel-head">
            <h2 className="td-panel-title">{isSunday ? 'Sunday off' : 'Off day'}</h2>
            <span className="td-panel-meta">To clear the backlog</span>
          </div>
          <OffDayCatchUp date={today} compact />
        </section>
      )}

      {backlog.length > 0 && (
        <section className="td-panel td-backlog">
          <button onClick={() => setBacklogOpen((o) => !o)} aria-expanded={backlogOpen} className="td-backlog-head">
            <span className="td-backlog-num tnum">{backlog.length}</span>
            <span className="td-backlog-text">
              <span className="td-backlog-title">overdue lectures</span>
              <span className="td-backlog-sub tnum">
                {schedule.missedDates?.length || 0} missed day{(schedule.missedDates?.length || 0) === 1 ? '' : 's'}
                {` · need ${paceNeeded}/day over ${daysLeft} study days`}
              </span>
            </span>
            <ChevronRight size={16} className={`td-backlog-chev ${backlogOpen ? 'is-open' : ''}`} />
          </button>
          {backlogOpen && (
            <div className="td-backlog-body">
              {backlog.map((l) => (
                <LectureCard key={l.id} lecture={{ ...l, isBacklog: true }} compact showDate onAdjust={(lec) => setAdjustLecture(lec)} />
              ))}
            </div>
          )}
        </section>
      )}

      <section className="td-panel td-pace">
        <div className="td-pace-row">
          <div className="td-pace-cell">
            <span className="td-pace-k">Overall</span>
            <span className="td-pace-v tnum">{overallPercent}%</span>
            <span className="td-pace-s tnum">{totalCompleted}/{totalLectures} lectures</span>
          </div>
          <div className="td-pace-cell">
            <span className="td-pace-k">Pace needed</span>
            <span className="td-pace-v tnum">{paceNeeded}</span>
            <span className="td-pace-s">lectures a day</span>
          </div>
          <div className="td-pace-cell">
            <span className="td-pace-k">Finish by</span>
            <span className="td-pace-v tnum">{schedule.estimatedEndDate ? formatDateShort(schedule.estimatedEndDate) : '—'}</span>
            <span className="td-pace-s">{daysLeft} study days left</span>
          </div>
        </div>
        <div className="td-pace-track">
          <div className="td-pace-fill" style={{ width: `${Math.max(overallPercent, 1.5)}%` }} />
        </div>
        <div className="td-subj-line">
          {subjects.map((s) => (
            <span key={s.name} className="td-subj">
              <span className="td-subj-dot" style={{ background: s.color }} />
              {s.name}
              <span className="td-subj-n tnum">{s.completed}/{s.total}</span>
            </span>
          ))}
        </div>
      </section>

            </div>

      <div className="td-col-main">
      {todayExtras.length > 0 && (
        <section className="td-panel">
          <div className="td-panel-head">
            <h2 className="td-panel-title"><span className="pt-plain">Also today</span><span className="pt-cine">Also today</span></h2>
          </div>
          <div className="td-list">
            {todayExtras.map((x) => (
              <div
                key={x.id}
                className="rounded-[var(--r-sm)] border border-dashed border-[var(--line)] px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="pill !text-[10px]">{x.kind === 'mock' ? 'Mock' : 'Revision'}</span>
                  <span className="text-[12.5px] font-semibold text-[var(--text)]">{x.title}</span>
                </div>
                <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-3)]">{x.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

{!isOffDay && todayPlan.length > 0 && (
        <section className="td-panel td-today">
          <div className="td-panel-head">
            <h2 className="td-panel-title"><span className="pt-plain">Today</span><span className="pt-cine">Tonight</span></h2>
            <span className="td-panel-meta tnum">{dayCountLabel(todayPlan)}</span>
            {backlogInToday > 0 && <span className="td-panel-alarm tnum">{backlogInToday} overdue</span>}
            {todayPlan.length > 0 && (
              <button
                onClick={() => markAttended(
                  todayPlan.filter((l) => completions[l.id] !== 'completed').map((l) => l.id),
                  `Marked ${dayCountPhrase(todayPlan.filter((l) => completions[l.id] !== 'completed'))} attended`,
                )}
                className={`td-mark-all${todayPlan.some((l) => completions[l.id] !== 'completed') ? '' : ' is-hidden'}`}
                aria-hidden={todayPlan.some((l) => completions[l.id] !== 'completed') ? undefined : 'true'}
                tabIndex={todayPlan.some((l) => completions[l.id] !== 'completed') ? 0 : -1}
                title="Mark every lecture today as attended"
              >
                Mark all
              </button>
            )}
            <button onClick={() => setPage('routine')} className="td-panel-link">
              Day plan
              <ChevronRight size={12} />
            </button>
          </div>
          <div className="td-list">
            {todayPlan.map((lecture) => (
              <LectureCard key={lecture.id} lecture={lecture} showTimeline onAdjust={(l) => setAdjustLecture(l)} />
            ))}
          </div>
        </section>
      )}

      {!preStart && !isOffDay && todayPlan.length === 0 && (
        <section className="td-panel td-panel-empty">
          <CheckCircle2 size={18} className="td-empty-ic" />
          <p className="td-empty-title">Nothing scheduled today</p>
          <p className="td-empty-body">{backlog.length > 0 ? `${backlog.length} backlog lectures pending` : 'On track with the plan'}</p>
        </section>
      )}

      {!preStart && tomorrowLectures.length > 0 && (
        <section className="td-panel td-tomorrow">
          <div className="td-panel-head">
            <h2 className="td-panel-title">Tomorrow</h2>
            <span className="td-panel-meta">{formatDateShort(tomorrow)}</span>
            <button onClick={() => setPage('schedule')} className="td-panel-link">
              Full schedule
              <ChevronRight size={12} />
            </button>
          </div>
          <div className="td-list td-list-compact">
            {tomorrowLectures.slice(0, 3).map((l) => (
              <LectureCard key={l.id} lecture={l} compact onAdjust={(lec) => setAdjustLecture(lec)} />
            ))}
          </div>
        </section>
      )}

      {preStart && startLectures.length > 0 && (
        <section className="td-panel td-tomorrow">
          <div className="td-panel-head">
            <h2 className="td-panel-title">Starts tomorrow · {formatDateShort(planStart)}</h2>
            <span className="td-panel-meta">
              {startLectures.length} lecture{startLectures.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="td-list td-list-compact">
            {startLectures.slice(0, 3).map((l) => (
              <LectureCard key={l.id} lecture={l} compact onAdjust={(lec) => setAdjustLecture(lec)} />
            ))}
          </div>
        </section>
      )}

      {preStart && dayAfterLectures.length > 0 && (
        <section className="td-panel td-tomorrow">
          <div className="td-panel-head">
            <h2 className="td-panel-title">{weekdayShort(dayAfter)} {formatDateShort(dayAfter)}</h2>
            <span className="td-panel-meta">
              {dayAfterLectures.length} lecture{dayAfterLectures.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="td-list td-list-compact">
            {dayAfterLectures.slice(0, 3).map((l) => (
              <LectureCard key={l.id} lecture={l} compact onAdjust={(lec) => setAdjustLecture(lec)} />
            ))}
          </div>
        </section>
      )}

      </div>

      {adjustLecture && (
        <LectureAdjustModal lecture={adjustLecture} onClose={() => setAdjustLecture(null)} />
      )}
    </div>
  );
}
