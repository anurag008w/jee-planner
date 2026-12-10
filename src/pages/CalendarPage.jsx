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

  return (
    <div className="animate-fadeIn space-y-4">
      <div className="ui-head !mb-0">
        <div className="min-w-0">
          <h1 className="ui-title !text-[21px] sm:!text-[var(--fs-display)] whitespace-nowrap">{MONTHS[month]} {year}</h1>
          <div className="ui-meta">
            <span className="tnum">{monthLectures.length} lectures</span>
            <span className="w-1 h-1 rounded-full bg-[var(--text-3)]" />
            <span className="tnum">{monthDone} done</span>
            <span className="w-1 h-1 rounded-full bg-[var(--text-3)]" />
            <span className="tnum">{monthOff} off</span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={() => setViewDate(new Date(year, month - 1))} className="btn-icon" aria-label="Previous month">
            <ChevronLeft size={18} />
          </button>
          <button
            onClick={() => setViewDate(new Date(2026, 8, 1))}
            className="h-8 px-2.5 rounded-[9px] text-[11.5px] font-semibold text-[var(--text-2)] hover:bg-[var(--surface-3)] hover:text-[var(--text)] transition-colors"
            title="Jump to the batch start"
          >
            Sep 2026
          </button>
          <button onClick={() => setViewDate(new Date(year, month + 1))} className="btn-icon" aria-label="Next month">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <Toggle active={sundaysOff} onClick={() => setSundaysOff(!sundaysOff)} label={sundaysOff ? 'Sundays off' : 'Sundays study'} title={sundaysOff ? 'Sundays ko study day banao' : 'Sundays ko off day banao'} />
        <Toggle active={saturdaysOff} onClick={() => setSaturdaysOff(!saturdaysOff)} label={saturdaysOff ? 'Saturdays off' : 'Saturdays study'} title={saturdaysOff ? 'Saturdays ko study day banao' : 'Saturdays ko off day banao'} />
        <Toggle active={allHolidaysOff} onClick={() => setAllCommonHolidays(!allHolidaysOff)} label={allHolidaysOff ? 'Holidays off' : 'Holidays study'} title={allHolidaysOff ? 'Saare common holidays ko study day banao' : 'Saare common holidays ko off day banao'} />
        <button
          onClick={() => setLegendOpen((v) => !v)}
          aria-expanded={legendOpen}
          className="ml-auto inline-flex items-center gap-1 h-7 px-2 rounded-[8px] text-[11px] font-medium text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-3)] transition-colors"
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

      <div className="flex flex-col xl:flex-row gap-4 items-start">
        <div className="flex-1 w-full card-surface overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--line)]">
            {DAYS.map((d, i) => (
              <div key={i} className="py-2 text-center text-[10px] font-semibold uppercase tracking-[.06em] text-[var(--text-3)]">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 cal-grid">
            {cells.map((cell, i) => {
              if (cell.type === 'empty') {
                return <div key={`e-${i}`} className="min-h-[58px] sm:min-h-[72px] border-b border-r border-[var(--line)]/60 bg-[var(--surface-2)]/40" />;
              }
              const isSelected = selectedDate === cell.dateStr;
              return (
                <button
                  key={cell.dateStr}
                  onClick={() => setSelectedDate(isSelected ? null : cell.dateStr)}
                  aria-label={`${cell.dateStr}: ${cell.isOff ? 'off day' : cell.lectures.length + ' lectures, ' + cell.completedCount + ' completed'}`}
                  aria-pressed={isSelected}
                  className={`relative min-h-[58px] sm:min-h-[72px] p-1 border-b border-r border-[var(--line)]/60 text-left overflow-hidden transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-soft)]'
                      : cell.isToday
                      ? 'bg-[var(--accent-soft)]/60'
                      : cell.isOff
                      ? 'bg-[var(--warn-soft)]/40'
                      : 'hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-0.5">
                    <span
                      className={`text-[11.5px] font-semibold w-[20px] h-[20px] rounded-full grid place-items-center leading-none shrink-0 tnum ${
                        cell.isToday
                          ? 'bg-[var(--accent)] text-white'
                          : cell.isMissed
                          ? 'text-[var(--bad)]'
                          : cell.isOff
                          ? 'text-[var(--warn)]'
                          : cell.lectures.length
                          ? 'text-[var(--text)]'
                          : 'text-[var(--text-3)]'
                      }`}
                    >
                      {cell.date}
                    </span>
                    {cell.allCompleted && <span className="w-1.5 h-1.5 rounded-full bg-[var(--ok)] shrink-0" />}
                  </div>

                  <div className="absolute left-1 right-1 bottom-1 flex items-center gap-[3px] flex-wrap">
                    {cell.isOff ? (
                      <span className="text-[8.5px] font-bold uppercase tracking-wide text-[var(--warn)]">off</span>
                    ) : cell.lectures.length > 0 ? (
                      <>
                        {cell.lectures.slice(0, 4).map((l) => (
                          <span
                            key={l.id}
                            className={`w-[5px] h-[5px] rounded-full shrink-0 ${l.isBacklog ? 'ring-1 ring-[var(--bad)]' : ''}`}
                            style={{ background: dotColor(l) }}
                            title={`${dotTitle(l)}${l.isBacklog ? ' (backlog)' : ''}`}
                          />
                        ))}
                        {cell.lectures.length > 4 && <span className="text-[8px] font-bold text-[var(--text-3)]">+{cell.lectures.length - 4}</span>}
                        {cell.completedCount > 0 && (
                          <span className="ml-auto text-[8px] font-bold tnum text-[var(--ok)]">{cell.completedCount}/{cell.lectures.length}</span>
                        )}
                      </>
                    ) : cell.isMissed ? (
                      <span className="w-[5px] h-[5px] rounded-full bg-[var(--bad)]" title="Missed day" />
                    ) : null}
                  </div>
                  {isSelected && <span className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-[var(--accent)]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="xl:w-[380px] w-full flex-shrink-0">
          {selectedDate ? (
            <div className="card-surface p-4 animate-scaleIn">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="min-w-0">
                  <h3 className="text-[14px] font-semibold text-[var(--text)] truncate">{formatDateFull(selectedDate)}</h3>
                  <div className="flex items-center gap-2 mt-0.5 text-[11.5px] text-[var(--text-3)]">
                    {selectedIsOff ? (
                      <span className="text-[var(--warn)] font-medium">Off day</span>
                    ) : (
                      <span>{selectedDayLectures.length} lecture{selectedDayLectures.length !== 1 ? 's' : ''}</span>
                    )}
                    {selectedIsMissed && !selectedIsOff && (
                      <span className="text-[var(--bad)] font-medium flex items-center gap-1"><AlertTriangle size={10} /> missed</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleOffDay(selectedDate)}
                    aria-pressed={selectedIsOff}
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[9px] text-[11px] font-semibold border transition-colors ${
                      selectedIsOff
                        ? 'border-[var(--line)] text-[var(--text-2)] hover:border-[var(--line-strong)]'
                        : 'border-[var(--line)] text-[var(--text-2)] hover:border-[var(--line-strong)]'
                    }`}
                    title={selectedIsOff ? 'Make it a study day again' : 'Mark this day as OFF'}
                  >
                    {selectedIsOff ? <CalendarCheck2 size={12} /> : <CalendarOff size={12} />}
                    {selectedIsOff ? 'Study day' : 'Mark off'}
                  </button>
                  <button onClick={() => setSelectedDate(null)} aria-label="Close day details" className="btn-icon !w-8 !h-8">
                    <X size={15} />
                  </button>
                </div>
              </div>

              {selectedIsOff ? (
                <div className="border-t border-[var(--line)] pt-3">
                  <OffDayCatchUp date={selectedDate} compact />
                </div>
              ) : selectedDayLectures.length === 0 ? (
                <div className="border-t border-[var(--line)] pt-6 pb-4 text-center">
                  {selectedIsSunday && selectedIsOff ? (
                    <>
                      <PartyPopper size={20} className="mx-auto mb-2 text-[var(--warn)]" />
                      <p className="text-[12.5px] font-medium text-[var(--text-2)]">Sunday</p>
                    </>
                  ) : (
                    <>
                      <Calendar size={20} className="mx-auto mb-2 text-[var(--text-3)]" />
                      <p className="text-[12.5px] font-medium text-[var(--text-2)]">No lectures</p>
                      <p className="text-[11px] text-[var(--text-3)] mt-0.5">{selectedDate < today ? 'Sab clear' : 'Plan khali hai'}</p>
                    </>
                  )}
                </div>
              ) : (
                <div className="border-t border-[var(--line)] pt-3 space-y-1.5">
                  {selectedDayLectures.map((l) => (
                    <LectureCard key={l.id} lecture={l} compact showTimeline showOriginal onAdjust={(lec) => setAdjustingLecture(lec)} />
                  ))}
                  {selectedDayLectures.some((l) => l.isBacklog) && (
                    <p className="text-[10.5px] text-[var(--bad)]/80 flex items-center gap-1 pt-1">
                      <AlertTriangle size={10} />
                      Backlog shifted to this day
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="card-surface ui-empty !py-6">
              <div className="ic"><Calendar size={18} /></div>
              <p className="text-[12.5px] font-medium text-[var(--text-2)]">No day selected</p>
              <p className="text-[11px] mt-0.5">Tap a date to see its lectures</p>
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
