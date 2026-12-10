import { useState } from 'react';
import useStore from '../store/useStore';
import { getSubjectColor, formatDate } from '../utils/helpers';
import { getLectureLoad } from '../data/chapterStrategy';
import { Check, ChevronRight, ArrowLeftRight, Clock } from 'lucide-react';

const SUBJECT_TONE = {
  Physics: 'var(--subj-physics)',
  Mathematics: 'var(--subj-math)',
  Chemistry: 'var(--subj-chem)',
  Biology: 'var(--subj-chem)',
};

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
      className={`shrink-0 grid place-items-center w-[22px] h-[22px] rounded-full border transition-all duration-150 active:scale-90 ${
        done
          ? 'bg-[var(--ok)] border-[var(--ok)] text-white'
          : 'border-[var(--line-strong)] text-transparent hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]'
      }`}
    >
      <Check size={12} strokeWidth={3.4} />
    </button>
  );
}

export default function LectureCard({ lecture, compact = false, showDate = false, showTimeline = false, showOriginal = false, onAdjust }) {
  const { toggleComplete, completions, setSelectedLecture } = useStore();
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
        className="ui-row !py-2.5"
        style={{ '--tone': isBacklog ? 'var(--bad)' : tone }}
        data-state={isCompleted ? 'done' : undefined}
        onClick={() => setSelectedLecture(lecture)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedLecture(lecture); } }}
      >
        <span className="ui-spine" style={{ background: isBacklog ? 'var(--bad)' : tone, color: isBacklog ? 'var(--bad)' : tone }} />
        <CheckDot done={isCompleted} onClick={() => toggleComplete(lecture.id)} label={isCompleted ? 'Mark incomplete' : 'Mark complete'} />
        <div className="ui-row-main">
          <p className="ui-row-title !text-[12.5px]">{lecture.topic}</p>
          <p className="ui-row-sub">
            <span style={{ color: tone }} className="font-semibold">{lecture.subject}</span>
            <span className="truncate">{lecture.chapterName}</span>
          </p>
        </div>
        {showDate && (
          <span className={`text-[10.5px] tnum shrink-0 ${isBacklog ? 'text-[var(--bad)] font-semibold' : 'text-[var(--text-3)]'}`}>
            {formatDate(displayDate)}
          </span>
        )}
        <ChevronRight size={14} className="text-[var(--text-3)] shrink-0" />
      </div>
    );
  }

  return (
    <div
      className={`ui-row items-start !px-3.5 !py-3 ${isCompleted ? 'opacity-90' : ''}`}
      style={{ '--tone': isCompleted ? 'var(--ok)' : isBacklog ? 'var(--bad)' : tone }}
      data-state={isCompleted ? 'done' : undefined}
      onClick={() => setSelectedLecture(lecture)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedLecture(lecture); } }}
    >
      {showTimeline && <span className="ui-spine" style={{ background: isCompleted ? 'var(--ok)' : isBacklog ? 'var(--bad)' : tone, color: isCompleted ? 'var(--ok)' : isBacklog ? 'var(--bad)' : tone }} />}
      <div className="pt-[3px]">
        <CheckDot done={isCompleted} onClick={() => toggleComplete(lecture.id)} label={isCompleted ? 'Mark incomplete' : 'Mark complete'} />
      </div>
      <div className="ui-row-main">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[.05em]" style={{ color: tone }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: tone }} />
            {lecture.chemistryBranch || lecture.subject}
          </span>
          {isBacklog && <span className="pill !h-[17px] !text-[9px] !bg-[var(--bad-soft)] !text-[var(--bad)]">Backlog</span>}
          {isOneShot && <span className="pill !h-[17px] !text-[9px]">One shot</span>}
        </div>
        <p className="ui-row-title mt-0.5">{lecture.topic}</p>
        <p className="ui-row-sub">
          <span className="truncate">{lecture.chapterName}</span>
          <span className="text-[var(--text-3)]">·</span>
          <span className="truncate">{lecture.facultyName}</span>
        </p>
        <button
          onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
          aria-expanded={open}
          className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--text-3)] hover:text-[var(--text)] transition-colors"
        >
          {open ? 'Less' : 'Details'}
          <ChevronRight size={11} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        <div className="ui-detail" data-open={open}>
          <div>{detail}</div>
        </div>
      </div>
      {showDate && (
        <span className={`text-[10.5px] tnum shrink-0 pt-1 ${isBacklog ? 'text-[var(--bad)] font-semibold' : 'text-[var(--text-3)]'}`}>
          {formatDate(displayDate)}
        </span>
      )}
      <ChevronRight size={14} className="text-[var(--text-3)] shrink-0 mt-1.5" />
    </div>
  );
}
