import { useState } from 'react';
import useStore from '../store/useStore';
import { getSubjectColor, formatDate, formatDateShort } from '../utils/helpers';
import { getLectureLoad } from '../data/chapterStrategy';
import { Check, ChevronRight, ArrowLeftRight, Clock } from 'lucide-react';
import { lectureHeadline, lectureSource, lectureChips, lectureTime } from '../lib/lectureTitle';

const SUBJECT_TONE = {
  Physics: 'var(--subj-physics)',
  Mathematics: 'var(--subj-math)',
  Chemistry: 'var(--subj-chem)',
  Biology: 'var(--subj-chem)',
};

// The chips read "0:00 - 2:11 of 4:22"; a row only needs where you are in the
// lecture, so the leading zero point is dropped to keep the line on one row.
const factsLine = (lecture) => lectureChips(lecture)
  .map((c) => c.label.replace(/^0:00\s*[-\u2013]\s*/, ''))
  .join(' \u00b7 ');

const shortSubject = (name) => (name === 'Mathematics' ? 'Maths' : /Chemistry$/.test(name || '') ? 'Chemistry' : name);

const toneFor = (lecture) => {
  if (lecture.chemistryBranch === 'Physical Chemistry') return '#3D82F6';
  if (lecture.chemistryBranch === 'Organic Chemistry') return '#B06BD8';
  if (lecture.chemistryBranch === 'Inorganic Chemistry') return '#2FA8A0';
  return SUBJECT_TONE[lecture.subject] || 'var(--accent)';
};

function CheckDot({ done, onClick, label }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      aria-label={label}
      aria-pressed={done}
      className={`check-dot shrink-0 grid place-items-center ${done ? 'is-done' : ''}`}
    >
      <Check size={15} strokeWidth={3.6} />
    </button>
  );
}

export default function LectureCard({ lecture, compact = false, pattern = false, showDate = false, showTimeline = false, showOriginal = false, onAdjust }) {
  const { toggleComplete, markAttended, completions, setSelectedLecture, lectureTitles } = useStore();
  const customTitle = (lectureTitles || {})[lecture.id];
  const [open, setOpen] = useState(false);
  const status = completions[lecture.id] || 'not_started';
  const isCompleted = status === 'completed';
  const isBacklog = !!lecture.isBacklog && !isCompleted;
  const isOneShot = !isCompleted && getLectureLoad(lecture) < 1;
  const subjectColor = getSubjectColor(lecture.subject);
  const displayDate = lecture.resolvedDate || lecture.newStudyDate;
  const shiftedFromOriginal = lecture.resolvedDate && lecture.resolvedDate !== lecture.newStudyDate;
  const tone = toneFor(lecture);

  const detail = (
    <div className="mt-2 pt-2 border-t border-[var(--line)] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[var(--text-3)]">
      <span className="inline-flex items-center gap-1"><Clock size={11} />{formatDate(displayDate)}</span>
      <span>{lecture.phase}</span>
      <span>Lec {lecture.lectureNumber}</span>
      <span className="truncate max-w-[180px]">{lecture.facultyName}</span>
      {isOneShot && <span className="text-[var(--ok)] font-semibold">0.5x effort</span>}
      {shiftedFromOriginal && <span className="text-[var(--warn)]">moved from {formatDate(lecture.newStudyDate)}</span>}
      {onAdjust && (
        <button
          onClick={(e) => { e.stopPropagation(); onAdjust(lecture); }}
          className="ml-auto inline-flex items-center gap-1 h-6 px-2 rounded-md border border-[var(--line)] text-[11px] font-semibold text-[var(--text-2)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
        >
          <ArrowLeftRight size={11} />
          Adjust
        </button>
      )}
    </div>
  );

  if (compact) {
    return (
      <div
        className="ui-row ui-row-compact !py-2.5"
        style={{ '--tone': tone }}
        data-state={isCompleted ? 'done' : undefined}
        data-backlog={isBacklog ? '' : undefined}
        onClick={() => setSelectedLecture(lecture)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedLecture(lecture); } }}
      >
        <CheckDot
        done={isCompleted}
        onClick={() => (isCompleted ? toggleComplete(lecture.id) : markAttended([lecture.id], 'Lecture marked attended'))}
        label={isCompleted ? 'Mark incomplete' : 'Mark attended'}
      />
        <div className="ui-row-main">
          <p className="ui-row-title !text-[12.5px] ui-row-title-clamp">{lectureHeadline(lecture, customTitle)}</p>
          {pattern ? (
            <p className="ui-row-meta">
              <span className="ui-row-subj" style={{ color: tone }}>
                <span className="ui-row-dot" style={{ background: tone }} />
                {shortSubject(lecture.chemistryBranch || lecture.subject)}
              </span>
              {lectureTime(lecture) && <span className="ui-row-time">{lectureTime(lecture)}</span>}
            </p>
          ) : (
            <p className="ui-row-facts">
              <span className="ui-row-subj" style={{ color: tone }}>{lecture.subject}</span>
              <span className="ui-row-fac">{lectureSource(lecture)}</span>
              {factsLine(lecture)}
            </p>
          )}
        </div>
        {showDate && (
          <span className={`text-[10.5px] tnum shrink-0 ${isBacklog ? 'text-[var(--bad)] font-semibold' : 'text-[var(--text-3)]'}`}>
            {pattern ? formatDateShort(displayDate) : formatDate(displayDate)}
          </span>
        )}
        <ChevronRight size={14} className="row-chev shrink-0" />
      </div>
    );
  }

  return (
    <div
      className={`ui-row items-start !px-3.5 !py-3 ${isCompleted ? 'opacity-90' : ''}`}
      style={{ '--tone': isCompleted ? 'var(--ok)' : tone }}
      data-state={isCompleted ? 'done' : undefined}
      data-backlog={isBacklog ? '' : undefined}
      onClick={() => setSelectedLecture(lecture)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedLecture(lecture); } }}
    >
      <div className="pt-[3px]">
        <CheckDot
        done={isCompleted}
        onClick={() => (isCompleted ? toggleComplete(lecture.id) : markAttended([lecture.id], 'Lecture marked attended'))}
        label={isCompleted ? 'Mark incomplete' : 'Mark attended'}
      />
      </div>
      <div className="ui-row-main">
        <p className="ui-row-title ui-row-title-clamp">{lectureHeadline(lecture, customTitle)}</p>
        <p className="ui-row-meta">
          <span className="ui-row-subj" style={{ color: tone }}>
            <span className="ui-row-dot" style={{ background: tone }} />
            {pattern ? shortSubject(lecture.chemistryBranch || lecture.subject) : (lecture.chemistryBranch || lecture.subject)}
          </span>
          {pattern ? (
            lectureTime(lecture) && <span className="ui-row-time">{lectureTime(lecture)}</span>
          ) : (
            <span className="ui-row-fac">{lectureSource(lecture)}</span>
          )}
        </p>
        {!pattern && (
          <p className="ui-row-facts">
            {isBacklog && <span className="ui-fact-overdue">Overdue</span>}
            {factsLine(lecture)}
          </p>
        )}
      </div>
      {showDate && (
        <span className={`ui-row-date text-[10.5px] tnum shrink-0 pt-1 ${isBacklog ? 'text-[var(--bad)] font-semibold' : 'text-[var(--text-3)]'}`}>
          {formatDate(displayDate)}
        </span>
      )}
      {onAdjust && showDate && (
        <button
          onClick={(e) => { e.stopPropagation(); onAdjust(lecture); }}
          aria-label="Adjust this lecture"
          className="row-act shrink-0"
        >
          <ArrowLeftRight size={13} />
        </button>
      )}
      <ChevronRight size={14} className="row-chev shrink-0 mt-1.5" />
    </div>
  );
}
