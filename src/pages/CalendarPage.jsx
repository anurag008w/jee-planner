import { useState } from 'react';
import useStore from '../store/useStore';
import LectureCard from '../components/LectureCard';
import LectureAdjustModal from '../components/LectureAdjustModal';
import OffDayCatchUp from '../components/OffDayCatchUp';
import { formatDateFull, getSubjectColor } from '../utils/helpers';
import { ChevronLeft, ChevronRight, Calendar, X, CalendarOff, CalendarCheck2, AlertTriangle, PartyPopper, Info } from 'lucide-react';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const dotColor = (l) => {
  if (l.chemistryBranch === 'Physical Chemistry') return '#22b8cf';
  if (l.chemistryBranch === 'Organic Chemistry') return '#a06be0';
  if (l.chemistryBranch === 'Inorganic Chemistry') return '#e069a8';
  return getSubjectColor(l.subject)?.hex || 'var(--accent)';
};

const dotTitle = (l) => (l.chemistryBranch ? `${l.subject} — ${l.chemistryBranch}` : l.subject);

export default function CalendarPage() {
  const { completions, schedule, settings, commonHolidays, toggleOffDay, setSundaysOff, setSaturdaysOff, setAllCommonHolidays, lectures } = useStore();
  const [adjustingLecture, setAdjustingLecture] = useState(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const today = schedule.today;
  const dayMap = schedule.dayMap || {};
  const offSet = new Set(settings.offDays || []);
  const missedSet = new Set(schedule.missedDates || []);

  const sundaysOff = settings.offDays.some((d) => new Date(d).getDay() === 0);
  const saturdaysOff = (settings.offDays || []).some((d) => new Date(d).getDay() === 6);
  const allHolidaysOff = commonHolidays.every((h) => settings.offDays.includes(h.date));

  const [viewDate, setViewDate] = useState(() => {
    const dStr = schedule.today || settings.startDate || '2026-09-11';
    const parts = dStr.split('-').map(Number);
    if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1])) return new Date(parts[0], parts[1] - 1, 1);
    return new Date(2026, 8, 1);
  });
  const [selectedDate, setSelectedDate] = useState(today || null);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startPadding = firstDay.getDay();

  const cells = [];
  for (let i = 0; i < startPadding; i++) cells.push({ type: 'empty' });
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dayLectures = dayMap[dateStr] || [];
    const isSunday = new Date(year, month, d).getDay() === 0;
    const isToday = dateStr === today;
    const isOff = offSet.has(dateStr);
    const isMissed = missedSet.has(dateStr);
    const completedCount = dayLectures.filter((l) => completions[l.id] === 'completed').length;
    const allCompleted = dayLectures.length > 0 && completedCount === dayLectures.length;
    cells.push({ type: 'day', date: d, dateStr, lectures: dayLectures, isSunday, isToday, isOff, isMissed, completedCount, allCompleted });
  }

  const selectedDayLectures = selectedDate ? (dayMap[selectedDate] || []) : [];
  const selectedIsOff = selectedDate ? offSet.has(selectedDate) : false;
  const selectedIsMissed = selectedDate ? missedSet.has(selectedDate) : false;
  const selectedIsSunday = selectedDate ? new Date(selectedDate).getDay() === 0 : false;

  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthLectures = Object.entries(dayMap).filter(([d]) => d.startsWith(monthKey)).flatMap(([, ls]) => ls);
  const monthDone = (lectures || []).filter((l) => (l.newStudyDate || '').startsWith(monthKey) && completions[l.id] === 'completed').length;
  const monthOff = (settings.offDays || []).filter((d) => d.startsWith(monthKey)).length;

  const todayLectures = today ? (dayMap[today] || []) : [];
  const todayDone = todayLectures.filter((l) => completions[l.id] === 'completed').length;
  const goToday = () => {
    const t = today || settings.startDate;
    if (!t) return;
    const [y, m] = t.split('-').map(Number);
    setViewDate(new Date(y, m - 1, 1));
    setSelectedDate(t);
  };

  return (
    <div className="animate-fadeIn space-y-4 cal-page">
      {/* ---------- month header ---------- */}
      <div className="ui-head cal-head !mb-0">
        <div className="min-w-0">
          <h1 className="ui-title cal-month-title">
            {MONTHS[month]} <span className="cal-year tnum">{year}</span>
          </h1>
          <div className="ui-meta">
            <span className="tnum">{monthLectures.length} lectures</span>
            <span className="w-1 h-1 rounded-full bg-[var(--text-3)]" />
            <span className="tnum">{monthDone} done</span>
            <span className="w-1 h-1 rounded-full bg-[var(--text-3)]" />
            <span className="tnum">{monthOff} off</span>
          </div>
        </div>
        <div className="cal-nav flex items-center gap-1.5 shrink-0">
          <button onClick={() => setViewDate(new Date(year, month - 1))} className="btn-icon !w-10 !h-10" aria-label="Previous month">
            <ChevronLeft size={18} />
          </button>
          <button
            onClick={goToday}
            className="h-10 px-3 rounded-[11px] text-[12.5px] font-bold text-[var(--text-2)] border border-[var(--line)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
            title="Jump to today"
          >
            Today
          </button>
          <button onClick={() => setViewDate(new Date(year, month + 1))} className="btn-icon !w-10 !h-10" aria-label="Next month">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* ---------- jump back to today when you have wandered off ---------- */}
      {selectedDate !== today && (
      <button
        onClick={goToday}
        className={`cal-today-strip card-surface w-full text-left ${selectedDate === today ? 'is-active' : ''}`}
      >
        <span className="cal-today-edge" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="cal-today-kicker">Today</span>
          <span className="cal-today-date">{today ? formatDateFull(today) : 'No date set'}</span>
        </span>
        <span className="cal-today-count tnum">
          {offSet.has(today) ? 'Off' : `${todayDone}/${todayLectures.length}`}
          <span className="cal-today-unit">{offSet.has(today) ? 'day' : 'done'}</span>
        </span>
        <ChevronRight size={16} className="cal-today-chev" />
      </button>
      )}

      {/* ---------- toggles + legend ---------- */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <Toggle active={sundaysOff} onClick={() => setSundaysOff(!sundaysOff)} label={sundaysOff ? 'Sundays off' : 'Sundays study'} title={sundaysOff ? 'Sundays ko study day banao' : 'Sundays ko off day banao'} />
        <Toggle active={saturdaysOff} onClick={() => setSaturdaysOff(!saturdaysOff)} label={saturdaysOff ? 'Saturdays off' : 'Saturdays study'} title={saturdaysOff ? 'Saturdays ko study day banao' : 'Saturdays ko off day banao'} />
        <Toggle active={allHolidaysOff} onClick={() => setAllCommonHolidays(!allHolidaysOff)} label={allHolidaysOff ? 'Holidays off' : 'Holidays study'} title={allHolidaysOff ? 'Saare common holidays ko study day banao' : 'Saare common holidays ko off day banao'} />
        <button
          onClick={() => setLegendOpen((v) => !v)}
          aria-expanded={legendOpen}
          className="ml-auto inline-flex items-center gap-1 h-9 px-2.5 rounded-[10px] text-[11.5px] font-semibold text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-3)] transition-colors"
        >
          <Info size={12} /> Legend
        </button>
      </div>

      {legendOpen && (
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-[var(--text-2)] rounded-[var(--r)] border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 animate-fadeIn">
          <Legend color="#3D82F6" label="Physics" />
          <Legend color="#D98A1F" label="Math" />
          <Legend color="#22b8cf" label="Physical Chem" />
          <Legend color="#a06be0" label="Organic Chem" />
          <Legend color="#e069a8" label="Inorganic Chem" />
          <Legend color="var(--ok)" label="Day complete" />
          <Legend color="var(--bad)" label="Missed" ring />
          <Legend color="var(--warn)" label="Off day" />
        </div>
      )}

      <div className="cal-layout">
        {/* ---------- the month ---------- */}
        <div className="card-surface overflow-hidden cal-month-card">
          <div className="grid grid-cols-7 cal-weekhead">
            {DAYS.map((d, i) => (
              <div key={i} className="cal-weekday">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 cal-grid">
            {cells.map((cell, i) => {
              if (cell.type === 'empty') {
                return <div key={`e-${i}`} className="cal-cell is-empty" />;
              }
              const isSelected = selectedDate === cell.dateStr;
              return (
                <button
                  key={cell.dateStr}
                  onClick={() => setSelectedDate(isSelected ? null : cell.dateStr)}
                  aria-label={`${cell.dateStr}: ${cell.isOff ? 'off day' : cell.lectures.length + ' lectures, ' + cell.completedCount + ' completed'}`}
                  aria-pressed={isSelected}
                  data-today={cell.isToday ? 'true' : undefined}
                  data-selected={isSelected ? 'true' : undefined}
                  data-off={cell.isOff ? 'true' : undefined}
                  className="cal-cell"
                >
                  <span className={`cal-num tnum ${cell.isToday ? 'is-today' : cell.isMissed ? 'is-missed' : cell.isOff ? 'is-off' : cell.lectures.length ? 'has-work' : 'is-idle'}`}>
                    {cell.date}
                  </span>
                  {cell.allCompleted && <span className="cal-done-dot" title="All lectures done" />}
                  <span className="cal-dots">
                    {cell.isOff ? (
                      <span className="cal-off-label">off</span>
                    ) : cell.lectures.length > 0 ? (
                      <>
                        {cell.lectures.slice(0, 4).map((l, di) => (
                          <span
                            key={l.id}
                            className={`cal-dot ${l.isBacklog ? 'is-backlog' : ''}`}
                            data-i={di}
                            style={{ background: dotColor(l) }}
                            title={`${dotTitle(l)}${l.isBacklog ? ' (backlog)' : ''}`}
                          />
                        ))}
                        {cell.lectures.length > 4 && <span className="cal-more tnum">+{cell.lectures.length - 4}</span>}
                      </>
                    ) : cell.isMissed ? (
                      <span className="cal-dot is-missed" title="Missed day" />
                    ) : null}
                  </span>
                  {cell.lectures.length > 0 && !cell.isOff && (
                    <span className={`cal-count tnum ${cell.completedCount > 0 ? 'is-done' : ''}`}>{cell.completedCount}/{cell.lectures.length}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ---------- the day ---------- */}
        <div className="cal-day-panel">
          {selectedDate ? (
            <div className="card-surface cal-day-card animate-scaleIn">
              <div className="cal-day-top">
                <div className="min-w-0">
                  <p className="cal-day-kicker">{selectedDate === today ? 'Today' : 'Selected day'}</p>
                  <h3 className="cal-day-title">{formatDateFull(selectedDate)}</h3>
                  <div className="cal-day-meta">
                    {selectedIsOff ? (
                      <span className="text-[var(--warn)] font-semibold">Off day</span>
                    ) : (
                      <span className="tnum">{selectedDayLectures.length} lecture{selectedDayLectures.length !== 1 ? 's' : ''}</span>
                    )}
                    {selectedIsMissed && !selectedIsOff && (
                      <span className="text-[var(--bad)] font-semibold flex items-center gap-1"><AlertTriangle size={11} /> missed</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleOffDay(selectedDate)}
                    aria-pressed={selectedIsOff}
                    className="cal-off-btn"
                    title={selectedIsOff ? 'Make it a study day again' : 'Mark this day as OFF'}
                  >
                    {selectedIsOff ? <CalendarCheck2 size={13} /> : <CalendarOff size={13} />}
                    {selectedIsOff ? 'Study day' : 'Mark off'}
                  </button>
                  <button onClick={() => setSelectedDate(null)} aria-label="Close day details" className="btn-icon !w-9 !h-9">
                    <X size={15} />
                  </button>
                </div>
              </div>

              {selectedIsOff ? (
                <div className="cal-day-body">
                  <OffDayCatchUp date={selectedDate} compact />
                </div>
              ) : selectedDayLectures.length === 0 ? (
                <div className="cal-day-empty">
                  {selectedIsSunday && selectedIsOff ? (
                    <>
                      <PartyPopper size={22} className="mx-auto mb-2 text-[var(--warn)]" />
                      <p className="text-[13px] font-semibold text-[var(--text-2)]">Sunday</p>
                    </>
                  ) : (
                    <>
                      <Calendar size={22} className="mx-auto mb-2 text-[var(--text-3)]" />
                      <p className="text-[13px] font-semibold text-[var(--text-2)]">No lectures</p>
                      <p className="text-[11.5px] text-[var(--text-3)] mt-1">{selectedDate < today ? 'Sab clear' : 'Plan khali hai'}</p>
                    </>
                  )}
                </div>
              ) : (
                <div className="cal-day-body space-y-1.5">
                  {selectedDayLectures.map((l) => (
                    <LectureCard key={l.id} lecture={l} compact showTimeline showOriginal onAdjust={(lec) => setAdjustingLecture(lec)} />
                  ))}
                  {selectedDayLectures.some((l) => l.isBacklog) && (
                    <p className="text-[11px] text-[var(--bad)]/85 flex items-center gap-1 pt-1">
                      <AlertTriangle size={11} />
                      Backlog shifted to this day
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="card-surface ui-empty !py-8 cal-day-empty-card">
              <div className="ic"><Calendar size={18} /></div>
              <p className="text-[13px] font-semibold text-[var(--text-2)]">No day selected</p>
              <p className="text-[11.5px] mt-1">Tap a date to see its lectures</p>
            </div>
          )}
        </div>
      </div>

      {adjustingLecture && (
        <LectureAdjustModal lecture={adjustingLecture} onClose={() => setAdjustingLecture(null)} />
      )}
    </div>
  );
}

function Toggle({ active, onClick, label, title }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[8px] text-[11px] font-semibold border transition-colors ${
        active
          ? 'border-[var(--warn)]/35 bg-[var(--warn-soft)] text-[var(--warn)]'
          : 'border-[var(--line)] text-[var(--text-2)] hover:border-[var(--line-strong)]'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-[var(--warn)]' : 'bg-[var(--ok)]'}`} />
      {label}
    </button>
  );
}

function Legend({ color, label, ring }) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        className="w-2 h-2 rounded-full"
        style={ring ? { border: `1.5px solid ${color}`, background: 'transparent' } : { background: color }}
      />
      {label}
    </span>
  );
}
