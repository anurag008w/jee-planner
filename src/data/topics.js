// Topics tab data access.
//
// Source of truth: one JSON object per chapter, produced by the research pass
// (draft contract v0.1). Today that is Physics chapter 1 only; every other
// chapter answers "not checked yet" rather than showing anything invented.
//
// The accessors are async and chapter-scoped: browsing subjects and chapters
// must not pull question text into memory. A real backend fetches one chapter
// when the student opens it.
//
// Rules carried from the contract:
//   - Frequency is papers seen of papers checked, deduped by paper id, and it is
//     never the same number as the question count.
//   - Printed total and subpart marks stay separate; if a paper prints no split
//     we say the allocation is unknown instead of dividing it ourselves.
//   - Priority words are Must practice / Learn / Later if short on time.
//   - Zero appearances means "not seen in the N checked papers", never "never asked".
//   - Old-syllabus papers stay out of current-syllabus counts.
//   - Coverage gaps are optional and data-driven: coverage.known_sessions,
//     coverage.checked_sessions and coverage.gaps[].session/.status. When a
//     subject has no gaps the header says nothing about gaps at all.
//   - Questions show a paraphrase plus a citation; the verbatim text is not
//     bulk-rendered here.

import ch01 from './topics/physics-ch01.json';

const PRIORITY_MAP = {
  'Must practice': 'must',
  Learn: 'learn',
  'Lower priority': 'lower',
  'Not a question topic': 'none',
};

const PRIORITY_LABEL = {
  must: 'Must practice',
  learn: 'Learn',
  lower: 'Later if short on time',
  none: 'Not a question topic',
};

const era = (corpus) => {
  const current = corpus.filter((c) => /^current/.test(c.syllabus_era || ''));
  const old = corpus.filter((c) => /old/i.test(c.syllabus_era || ''));
  const sessions = current.map((c) => c.session).filter(Boolean);
  const parse = (s) => {
    const [mon, year] = String(s).split(' ');
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return new Date(Number(year), Math.max(0, months.indexOf(mon)), 1).getTime();
  };
  const sorted = sessions.slice().sort((a, b) => parse(a) - parse(b));
  const short = (s) => {
    const [mon, year] = String(s).split(' ');
    return `${mon ? mon.slice(0, 3) : ''} ${year || ''}`.trim();
  };
  return {
    checked: current.length,
    oldExcluded: old.length,
    from: sorted.length ? short(sorted[0]) : '',
    to: sorted.length ? short(sorted[sorted.length - 1]) : '',
    range: sorted.length ? `${short(sorted[0])} - ${short(sorted[sorted.length - 1])}` : '',
    provenance: current.reduce((acc, c) => {
      acc[c.provenance] = (acc[c.provenance] || 0) + 1;
      return acc;
    }, {}),
  };
};

const buildChapter = (raw) => {
  const papers = era(raw.corpus);
  const byPaper = new Map(raw.corpus.map((c) => [c.id, c]));

  // Every question, mapped to the shape the UI reads.
  const questions = raw.questions.map((q) => ({
    id: q.qid,
    session: q.session,
    paperCode: q.paper_code,
    paperId: q.paper,
    question: q.question,
    printedMarks: q.printed_marks,
    subpartMarks: q.subpart_marks ?? null,
    marksBasis: q.marks_basis,
    format: q.format,
    paraphrase: q.paraphrase || '',
    url: q.url,
    provenance: q.provenance,
    primary: q.primary,
    secondary: q.secondary || [],
  }));

  const topics = raw.subtopics.map((st) => {
    const linked = questions.filter((q) => q.primary === st.id || q.secondary.includes(st.id));
    const paperIds = [...new Set(linked.map((q) => q.paperId))];
    const sessions = [...new Set(linked.map((q) => q.session))];
    const priority = PRIORITY_MAP[st.priority] || 'learn';
    const patterns = Object.values(linked.reduce((acc, q) => {
      const key = `${q.format}|${q.printedMarks}`;
      acc[key] = acc[key] || { id: key, label: q.format, marks: q.printedMarks, count: 0, example: q };
      acc[key].count += 1;
      return acc;
    }, {})).sort((a, b) => b.count - a.count);

    return {
      id: st.id,
      name: st.name,
      section: st.textbook_section,
      locator: `${raw.chapter.textbook.title.split(',')[0]} §${st.textbook_section}, pp.${raw.chapter.textbook.printed_pages}`,
      textbookUrl: raw.chapter.textbook.url,
      priority,
      priorityLabel: PRIORITY_LABEL[priority],
      reason: st.priority_reason,
      checkedPapers: papers.checked,
      papersSeen: paperIds.length,
      sessions,
      frequency: paperIds.length
        ? `seen in ${paperIds.length} of ${papers.checked} papers`
        : `not seen in ${papers.checked} papers`,
      frequencyLong: paperIds.length
        ? `Seen in ${paperIds.length} of ${papers.checked} papers checked, ${papers.range}.`
        : `Not seen in the ${papers.checked} papers checked, ${papers.range}.`,
      marksObserved: [...new Set(linked.map((q) => q.printedMarks))].sort((a, b) => b - a),
      patterns,
      questions: linked,
      reps: linked.slice(0, 2),
    };
  });

  return {
    id: `phy-ch${String(raw.chapter.no).padStart(2, '0')}`,
    name: raw.chapter.title,
    number: raw.chapter.no,
    status: 'researched',
    subjectId: 'physics',
    topics,
    topicCount: topics.length,
    mustCount: topics.filter((t) => t.priority === 'must').length,
    context: {
      papersChecked: papers.checked,
      knownSessions: raw.coverage.known_sessions ?? null,
      checkedSessions: raw.coverage.checked_sessions ?? null,
      gaps: Array.isArray(raw.coverage.gaps) ? raw.coverage.gaps : [],
      oldExcluded: papers.oldExcluded,
      range: papers.range,
      provenance: papers.provenance,
      boardWeight: raw.chapter.board_weight,
      textbook: raw.chapter.textbook,
      note: raw.coverage.note,
    },
  };
};

const CHAPTERS = { physics: [buildChapter(ch01)] };
const SUBJECTS = [
  { id: 'physics', name: 'Physics' },
  { id: 'chemistry', name: 'Chemistry' },
  { id: 'mathematics', name: 'Mathematics' },
];

export async function listSubjects() {
  return SUBJECTS.map((s) => {
    const chapters = CHAPTERS[s.id] || [];
    return {
      ...s,
      chapterCount: chapters.length,
      researchedChapters: chapters.length,
      topicCount: chapters.reduce((n, c) => n + c.topicCount, 0),
      mustCount: chapters.reduce((n, c) => n + c.mustCount, 0),
    };
  });
}

export async function listChapters(subjectId) {
  return (CHAPTERS[subjectId] || []).map(({ topics, ...c }) => c);
}

export async function getChapterTopics(subjectId, chapterId) {
  const chapter = (CHAPTERS[subjectId] || []).find((c) => c.id === chapterId);
  return chapter || null;
}
