import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, ChevronLeft, Search, ExternalLink, AlertCircle, BookOpen } from 'lucide-react';
import { getSubjectColor, getSubjectMeta } from '../utils/helpers';
import { listSubjects, listChapters, getChapterTopics } from '../data/topics';

const RANK = { must: 0, learn: 1, lower: 2, none: 3 };

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const m = (n) => `${n} mark${n === 1 ? '' : 's'}`;

// printedMarks is the question's total as printed. A null subpartMarks means the
// paper prints no split, not that the marks are unknown, so the wording says
// which of the two is missing.
const marksText = (q) => {
  if (q.subpartMarks == null) return `${m(q.printedMarks)} · no subpart split`;
  if (q.subpartMarks === q.printedMarks) return m(q.printedMarks);
  return `${q.subpartMarks} of ${q.printedMarks} marks`;
};

const marksRange = (list) => {
  if (!list || !list.length) return '';
  const lo = Math.min(...list);
  const hi = Math.max(...list);
  if (lo === hi) return `${lo} mark${lo === 1 ? '' : 's'}`;
  return `${lo}-${hi} marks`;
};

function PriorityChip({ topic }) {
  return <span className="tp-chip" data-tone={topic.priority}>{topic.priorityLabel}</span>;
}

function EmptyState({ title, body }) {
  return (
    <div className="tp-empty">
      <AlertCircle size={18} className="tp-empty-icon" aria-hidden="true" />
      <p className="tp-empty-title">{title}</p>
      <p className="tp-empty-body">{body}</p>
    </div>
  );
}

function Skeleton({ rows = 3 }) {
  return (
    <div className="tp-list" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="tp-skel" />)}
    </div>
  );
}

// The header count label is the data's own words (corpus_status.label), never
// rebuilt here, so Physics reads "11 papers checked" and Chemistry reads
// "10 of 11 known sessions checked" without the page knowing which is which.
const gapLine = (gaps, unverified) => {
  const missing = (gaps || []).map((g) => (typeof g === 'string' ? g : g.session)).filter(Boolean);
  const unv = (unverified || []).map((g) => (typeof g === 'string' ? g : g.session)).filter(Boolean);
  const parts = [];
  if (missing.length) parts.push(`Not yet obtained: ${missing.join(', ')}`);
  if (unv.length) parts.push(`${unv.join(', ')}: existence unverified`);
  return parts.length ? `${parts.join(' · ')}.` : null;
};

function ChapterContext({ context }) {
  const prov = context.provenance || {};
  const gap = gapLine(context.gaps, context.unverified);
  return (
    <div className="tp-ctx">
      <p className="tp-ctx-line tnum">
        <b>{context.label}</b>{context.range ? ` · ${context.range}` : ''}
      </p>
      {gap && <p className="tp-ctx-line tnum">{gap}</p>}
      {context.boardWeight && (
        <p className="tp-ctx-line">
          SCERT chapter weight {context.boardWeight.marks} marks ({context.boardWeight.marks_with_option} with option). Chapter-level context, not a per-topic promise.
        </p>
      )}
      {Object.keys(prov).length > 0 && (
        <p className="tp-ctx-line">
          Provenance: {Object.entries(prov).map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`).join(', ')}.
        </p>
      )}
    </div>
  );
}

// One topic = one textbook subtopic. The default view is deliberately quiet:
// priority, how often it came up in the checked corpus, and at most two
// paraphrased questions with their citation.
function TopicCard({ topic, open, onToggle }) {
  const [seeAll, setSeeAll] = useState(false);
  const [markFilter, setMarkFilter] = useState(null);
  const [sessionFilter, setSessionFilter] = useState(null);
  const panelId = `tp-panel-${topic.id}`;

  useEffect(() => {
    if (!open) { setSeeAll(false); setMarkFilter(null); setSessionFilter(null); }
  }, [open]);

  const sessions = useMemo(() => topic.sessions, [topic.sessions]);
  const marks = topic.marksObserved;
  const shown = topic.questions.filter((q) =>
    (!markFilter || q.printedMarks === markFilter) && (!sessionFilter || q.session === sessionFilter));
  const splitMarks = topic.questions.some((q) => q.subpartMarks != null && q.subpartMarks !== q.printedMarks);
  const unknownMarks = topic.questions.some((q) => q.subpartMarks == null);

  return (
    <div className="tp-topic" data-open={open ? '' : undefined}>
      <button type="button" className="tp-topic-head" aria-expanded={open ? 'true' : 'false'} aria-controls={panelId} onClick={onToggle}>
        <span className="tp-topic-main">
          <span className="tp-topic-top">
            <PriorityChip topic={topic} />
            <span className="tp-topic-name">{topic.name}</span>
          </span>
          <span className="tp-topic-meta tnum">
            <span className={topic.basisReason ? 'tp-basis' : undefined}>{topic.frequency}</span>
            {topic.marksObserved.length > 0 && (
              <><span className="tp-dot" aria-hidden="true" /><span>{marksRange(topic.marksObserved)}</span></>
            )}
          </span>
          {topic.reps.length > 0 && (
            <span className="tp-reps">
              {topic.reps.map((q) => (
                <span key={q.id} className="tp-rep">
                  {q.text && <span className="tp-rep-label">{q.text}</span>}
                  <span className="tp-rep-meta tnum">{q.session} · {q.question} · {q.printedMarks}m</span>
                </span>
              ))}
              {topic.questions.length > 2 && (
                <span className="tp-rep-more tnum">+{topic.questions.length - 2} more question{topic.questions.length - 2 === 1 ? '' : 's'}</span>
              )}
            </span>
          )}
        </span>
        <ChevronRight size={15} className={`tp-chev ${open ? 'is-open' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="tp-topic-body" id={panelId}>
          <p className="tp-loc">
            <BookOpen size={12} aria-hidden="true" />
            {topic.textbookUrl ? (
              <a href={topic.textbookUrl} target="_blank" rel="noreferrer">{topic.locator}</a>
            ) : topic.locator}
          </p>
          {topic.frequencyLong && <p className="tp-reason tnum">{topic.frequencyLong}</p>}
          {topic.reason && !topic.basisReason && <p className="tp-reason">Why this priority: {topic.reason}.</p>}

          {topic.patterns.length > 0 && (
            <div className="tp-block">
              <p className="tp-block-k">Observed shapes · {plural(topic.patterns.length, 'shape', 'shapes')}</p>
              <ul className="tp-formats">
                {topic.patterns.map((p) => (
                  <li key={p.id} className="tp-format">
                    <span className="tp-format-label">{p.label}</span>
                    <span className="tp-format-meta tnum">{m(p.marks)} · {p.count}×</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="tp-block">
            <p className="tp-block-k">Questions · {plural(topic.questions.length, 'question', 'questions')} in {plural(topic.checkedPapers, 'checked paper', 'checked papers')}</p>
            {(splitMarks || unknownMarks) && (
              <p className="tp-block-hint">
                Marks are the printed total of the question. Where a paper prints a subpart split, both numbers are shown; where it prints none, the allocation is left unknown.
              </p>
            )}
            {topic.questions.length === 0 ? (
              <p className="tp-block-empty">
                Not seen in the {plural(topic.checkedPapers, 'paper', 'papers')} checked. That is not the same as never asked.
              </p>
            ) : (
              <>
                {seeAll && (marks.length > 1 || sessions.length > 1) && (
                  <div className="tp-filters" role="group" aria-label="Filter questions">
                    {marks.length > 1 && (
                      <span className="tp-filter-group">
                        {marks.map((mk) => (
                          <button key={mk} type="button" className="tp-filter" aria-pressed={markFilter === mk ? 'true' : 'false'} onClick={() => setMarkFilter(markFilter === mk ? null : mk)}>{m(mk)}</button>
                        ))}
                      </span>
                    )}
                    {sessions.length > 1 && (
                      <span className="tp-filter-group">
                        {sessions.map((s) => (
                          <button key={s} type="button" className="tp-filter" aria-pressed={sessionFilter === s ? 'true' : 'false'} onClick={() => setSessionFilter(sessionFilter === s ? null : s)}>{s}</button>
                        ))}
                      </span>
                    )}
                  </div>
                )}

                <ul className="tp-evidence">
                  {(seeAll ? shown : topic.questions.slice(0, 2)).map((q) => (
                    <li key={q.id} className="tp-ev">
                      <span className="tp-ev-main">
                        {q.text && <span className="tp-ev-title">{q.text}</span>}
                        <span className="tp-ev-meta tnum">{q.session} · {q.paperCode} · {q.question} · {q.format} · {marksText(q)}</span>
                      </span>
                      {q.url ? (
                        <a className="tp-ev-link" href={q.url} target="_blank" rel="noreferrer">Paper <ExternalLink size={12} aria-hidden="true" /></a>
                      ) : <span className="tp-ev-link is-muted">No link</span>}
                    </li>
                  ))}
                </ul>

                {topic.questions.length > 2 && (
                  <button type="button" className="tp-seeall" aria-expanded={seeAll ? 'true' : 'false'} onClick={() => setSeeAll((v) => !v)}>
                    {seeAll ? 'Show fewer' : `See all ${plural(topic.questions.length, 'question', 'questions')}`}
                  </button>
                )}
                <p className="tp-count" aria-live="polite">
                  Showing {seeAll ? shown.length : Math.min(2, topic.questions.length)} of {topic.questions.length}
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function TopicsPage() {
  const [subjects, setSubjects] = useState(null);
  const [chapters, setChapters] = useState(null);
  const [chapter, setChapter] = useState(null);
  const [subjectId, setSubjectId] = useState(null);
  const [chapterId, setChapterId] = useState(null);
  const [query, setQuery] = useState('');
  const [openTopic, setOpenTopic] = useState(null);
  const [onlyMust, setOnlyMust] = useState(false);

  const subject = subjects ? subjects.find((s) => s.id === subjectId) || null : null;

  useEffect(() => { let a = true; listSubjects().then((r) => { if (a) setSubjects(r); }); return () => { a = false; }; }, []);
  useEffect(() => {
    if (!subjectId) { setChapters(null); return undefined; }
    let a = true; setChapters(null);
    listChapters(subjectId).then((r) => { if (a) setChapters(r); });
    return () => { a = false; };
  }, [subjectId]);
  useEffect(() => {
    if (!subjectId || !chapterId) { setChapter(null); return undefined; }
    let a = true; setChapter(null);
    getChapterTopics(subjectId, chapterId).then((c) => { if (a) setChapter(c); });
    return () => { a = false; };
  }, [subjectId, chapterId]);

  const onKeyDown = useCallback((e) => {
    if (e.key !== 'Escape') return;
    if (openTopic) { setOpenTopic(null); return; }
    if (chapterId) { setChapterId(null); setQuery(''); return; }
    if (subjectId) { setSubjectId(null); setQuery(''); }
  }, [openTopic, chapterId, subjectId]);

  const q = query.trim().toLowerCase();
  const topics = useMemo(() => {
    if (!chapter) return [];
    return chapter.topics
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.section.includes(q))
      .filter((t) => !onlyMust || t.priority === 'must')
      .slice()
      .sort((a, b) => (RANK[a.priority] ?? 9) - (RANK[b.priority] ?? 9) || a.name.localeCompare(b.name));
  }, [chapter, q, onlyMust]);

  const goSubjects = () => { setSubjectId(null); setChapterId(null); setQuery(''); setOpenTopic(null); };
  const goChapters = () => { setChapterId(null); setQuery(''); setOpenTopic(null); };

  return (
    <div className="tp-page animate-fadeIn" onKeyDown={onKeyDown}>
      <header className="ui-head">
        <div className="min-w-0">
          <h1 className="ui-title">Topics</h1>
          <div className="ui-meta"><span>Subject → Chapter → Topic</span></div>
        </div>
      </header>

      <nav className="tp-crumbs" aria-label="Breadcrumb">
        <button type="button" onClick={goSubjects} className="tp-crumb" aria-current={!subjectId ? 'page' : undefined}>All subjects</button>
        {subject && (
          <>
            <ChevronRight size={12} className="tp-crumb-sep" aria-hidden="true" />
            <button type="button" onClick={goChapters} className="tp-crumb" aria-current={!chapterId ? 'page' : undefined}>{subject.name}</button>
          </>
        )}
        {chapter && (
          <>
            <ChevronRight size={12} className="tp-crumb-sep" aria-hidden="true" />
            <span className="tp-crumb is-current">{chapter.name}</span>
          </>
        )}
      </nav>

      {subjectId && (
        <div className="tp-tools">
          <div className="tp-search">
            <Search size={14} className="tp-search-icon" aria-hidden="true" />
            <input
              type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder={chapterId ? 'Search topics or section' : 'Search chapters'}
              aria-label={chapterId ? 'Search topics or section' : 'Search chapters'}
              className="tp-search-input"
            />
          </div>
          {chapterId && (
            <button type="button" onClick={() => setOnlyMust((v) => !v)} aria-pressed={onlyMust ? 'true' : 'false'} className="tp-toggle">Must only</button>
          )}
        </div>
      )}

      {!subjectId && (
        !subjects ? <Skeleton rows={3} /> : (
          <div className="tp-grid">
            {subjects.map((s) => {
              const meta = getSubjectMeta(s.name);
              const color = getSubjectColor(s.name);
              return (
                <button key={s.id} type="button" onClick={() => { setSubjectId(s.id); setQuery(''); }} className="tp-card">
                  <span className="tp-card-bar" style={{ background: meta.hex || color }} aria-hidden="true" />
                  <span className="tp-card-body">
                    <span className="tp-card-title">{s.name}</span>
                    <span className="tp-card-meta tnum">
                      {s.researched
                        ? `${s.completeChapters} of ${plural(s.chapterCount, 'chapter', 'chapters')} checked`
                        : 'Not checked yet'}
                    </span>
                    <span className="tp-card-sub">
                      {s.researched
                        ? s.corpusLabel || 'Open to see chapters and topics'
                        : s.chapterCount
                          ? `${plural(s.chapterCount, 'chapter', 'chapters')} listed, none checked yet`
                          : 'Topics appear once the research pass covers this subject'}
                    </span>
                  </span>
                  <ChevronRight size={16} className="tp-chev" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )
      )}

      {subjectId && !chapterId && (
        !chapters ? <Skeleton rows={3} /> : (
          <div className="tp-list">
            {chapters.length === 0 && (
              <EmptyState
                title={`${subject ? subject.name : 'This subject'} is not checked yet`}
                body="No chapter has a verified question ledger for this subject. It stays empty rather than showing guessed topics."
              />
            )}
            {chapters
              .filter((c) => !q || c.name.toLowerCase().includes(q))
              .map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={!c.complete}
                  aria-disabled={c.complete ? undefined : 'true'}
                  onClick={() => { if (!c.complete) return; setChapterId(c.id); setOpenTopic(null); setQuery(''); }}
                  className="tp-row"
                  data-pending={c.complete ? undefined : ''}
                >
                  <span className="tp-row-num tnum" aria-hidden="true">{c.number}</span>
                  <span className="tp-row-main">
                    <span className="tp-row-title">{c.name}</span>
                    <span className="tp-row-meta tnum">
                      {c.complete
                        ? [c.topics != null ? plural(c.topics, 'topic', 'topics') : null,
                           c.mustPractice ? `${c.mustPractice} must` : null]
                            .filter(Boolean).join(' · ') || 'Checked'
                        : 'Not checked yet'}
                    </span>
                  </span>
                  {c.complete
                    ? <ChevronRight size={16} className="tp-chev" aria-hidden="true" />
                    : <span className="tp-chev-spacer" aria-hidden="true" />}
                </button>
              ))}
            {chapters.length > 0 && chapters.every((c) => !c.complete) && (
              <EmptyState
                title={`${subject ? subject.name : 'This subject'} is not checked yet`}
                body="Every chapter is listed from the manifest, but none is checked and validated, so none opens. Chapters become openable as the research pass finishes them."
              />
            )}
            {chapters.length > 0 && (
              <p className="tp-pending-note">
                Only chapters the research pass has finished appear here. Every other chapter is not checked yet, and is not filled in with guesses.
              </p>
            )}
          </div>
        )
      )}

      {chapterId && (
        !chapter ? <Skeleton rows={4} /> : (
          <div className="tp-list">
            <ChapterContext context={chapter.context} />
            <p className="tp-count tp-count-top tnum">
              {plural(chapter.topics.length, 'topic', 'topics')} · {chapter.mustCount} must
              {(q || onlyMust) ? ` · showing ${topics.length}` : ''}
            </p>
            {topics.length === 0 && (
              <EmptyState
                title="Nothing matches that"
                body={onlyMust ? 'No must-practice topic matches this filter in this chapter.' : 'No topic in this chapter matches that search.'}
              />
            )}
            {topics.map((t) => (
              <TopicCard key={t.id} topic={t} open={openTopic === t.id} onToggle={() => setOpenTopic(openTopic === t.id ? null : t.id)} />
            ))}
          </div>
        )
      )}

      {chapterId && (
        <button type="button" onClick={goChapters} className="tp-back">
          <ChevronLeft size={14} aria-hidden="true" /> All chapters in {subject ? subject.name : 'this subject'}
        </button>
      )}
    </div>
  );
}
