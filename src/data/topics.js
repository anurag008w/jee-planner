// Topics tab data access, manifest-driven, on the research bundle's own schema.
//
// WHAT DRIVES WHAT
//   src/data/topics/manifest.json  the only list of subjects and chapters.
//                                  Per chapter: chapter_no, title, file,
//                                  complete, validated, corpus_label,
//                                  gap_sessions, board_weight_present.
//                                  A null file means not built (Maths).
//   src/data/topics/*.json         one research file per chapter, named by the
//                                  manifest row's `file`.
// Adding a chapter is a manifest row plus a file; no page code changes.
//
// Chapter files are loaded through a lazy glob, so browsing subjects and
// chapters never pulls question text into memory.
//
// FIELDS THE PAGE READS, all from the files as delivered
//   corpus_status.label        the header's count label, verbatim
//   corpus_status.gap_sessions [{session,status}], unverified_sessions
//   coverage.coverage_range, coverage.corpus_provenance, coverage.note
//   chapter.board_weight       optional; Chemistry has no numbers, so no line
//   chapter.textbook           title, printed_pages, url
//   subtopics[]                papers_any is the paper count; questions_primary
//                              and questions_secondary are question counts;
//                              marks_observed, priority, priority_reason
//   questions[]                app_text for the line (paraphrase when a file has
//                              no app_text), printed_marks, subpart_marks,
//                              marks_basis, format, url, provenance, primary,
//                              secondary
//
// RULES
//   - A chapter opens only when complete && validated && file present.
//   - A subject with no complete chapters is "not checked yet" because the
//     manifest says so, never because files are absent.
//   - No board weight number, no weight line. Never a zero.
//   - Frequency is papers seen of papers checked, taken from papers_any, and is
//     never the same number as the question count.
//   - Printed total and subpart marks stay separate; a null subpart split is
//     reported as "no subpart split", never divided by us.
//   - Zero appearances means "not seen in the N checked papers", never "never asked".
//   - Questions show app_text plus a citation; research_only_verbatim rows are
//     not bulk-rendered.

import manifest from './topics/manifest.json';

const CHAPTER_FILES = import.meta.glob('./topics/*.json');

const SUBJECT_NAMES = { physics: 'Physics', chemistry: 'Chemistry', maths: 'Mathematics' };

const PRIORITY_MAP = {
  'Must practice': 'must',
  Learn: 'learn',
  'Later if short on time': 'lower',
  'Lower priority': 'lower',
  'Not a question topic': 'none',
};

const PRIORITY_LABEL = {
  must: 'Must practice',
  learn: 'Learn',
  lower: 'Later if short on time',
  none: 'Not a question topic',
};

const subjectRows = () => Object.entries(manifest.subjects || {}).map(([id, s]) => ({
  id,
  name: SUBJECT_NAMES[id] || id,
  chaptersTotal: s.chapters_total ?? (s.chapters || []).length,
  chaptersComplete: s.chapters_complete ?? 0,
  corpusStatus: s.corpus_status || null,
  rows: (s.chapters || []).map((c) => ({ ...c, subjectId: id })),
}));

const chapterId = (no) => `ch${String(no).padStart(2, '0')}`;
const isOpenable = (row) => !!(row && row.complete && row.validated && row.file);

// About 120 characters, cut at a word boundary, with an ellipsis when cut.
const trimVerbatim = (text, limit = 120) => {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length <= limit) return s;
  const cut = s.slice(0, limit);
  const at = cut.lastIndexOf(' ');
  return `${(at > 60 ? cut.slice(0, at) : cut).replace(/[\s,;:.\-]+$/, '')}\u2026`;
};

const buildChapter = (raw, row) => {
  const status = raw.corpus_status || {};
  const coverage = raw.coverage || {};
  const papersChecked = status.papers_checked ?? coverage.papers_checked ?? 0;

  const questions = (raw.questions || []).map((q) => ({
    id: q.qid,
    session: q.session,
    paperCode: q.paper_code,
    paperId: q.paper,
    question: q.question,
    // The line a student reads, in order of preference:
    //   1. app_text, the research side's own app-ready sentence;
    //   2. paraphrase, which is what Physics and Chemistry rows already show;
    //   3. text_verbatim trimmed to ~120 characters on a word boundary, for the
    //      Maths files that carry neither of the first two (the text was read
    //      from the page image, so it is real, just not app-ready);
    //   4. nothing, and the row shows its citation only.
    text: q.app_text || q.paraphrase || trimVerbatim(q.text_verbatim) || '',
    printedMarks: q.printed_marks,
    subpartMarks: q.subpart_marks ?? null,
    marksBasis: q.marks_basis,
    format: q.format,
    url: q.url || null,
    provenance: q.provenance,
    primary: q.primary,
    secondary: q.secondary || [],
  }));

  const topics = (raw.subtopics || []).map((st) => {
    const linked = questions.filter((q) => q.primary === st.id || q.secondary.includes(st.id));
    const priority = PRIORITY_MAP[st.priority] || 'learn';
    const patterns = Object.values(linked.reduce((acc, q) => {
      const key = `${q.format}|${q.printedMarks}`;
      acc[key] = acc[key] || { id: key, label: q.format, marks: q.printedMarks, count: 0 };
      acc[key].count += 1;
      return acc;
    }, {})).sort((a, b) => b.count - a.count);

    const seen = st.papers_any ?? 0;
    // A Must chip sitting above "not seen in N papers" reads as a contradiction.
    // The bundle now says why a subtopic is prioritised: `foundational` means it
    // is a building block, so the card shows the research's reason instead of a
    // frequency line. `frequency` keeps the appearance line unchanged.
    const basis = st.priority_basis || null;
    const buildingBlock = basis === 'foundational' && seen === 0;
    const contradiction = priority === 'must' && seen === 0;
    const basisReason = (buildingBlock || contradiction) && st.priority_reason ? st.priority_reason : '';
    return {
      id: st.id,
      name: st.name,
      section: st.textbook_section,
      locator: raw.chapter?.textbook
        ? `${String(raw.chapter.textbook.title).split(',')[0]} §${st.textbook_section}, pp.${raw.chapter.textbook.printed_pages}`
        : `§${st.textbook_section}`,
      textbookUrl: raw.chapter?.textbook?.url || null,
      priority,
      priorityLabel: PRIORITY_LABEL[priority],
      priorityBasis: basis,
      buildingBlock: !!buildingBlock,
      basisReason,
      reason: st.priority_reason,
      checkedPapers: papersChecked,
      papersSeen: seen,
      questionsPrimary: st.questions_primary ?? 0,
      questionsSecondary: st.questions_secondary ?? 0,
      sessions: [...new Set(linked.map((q) => q.session))],
      frequency: basisReason
        ? basisReason
        : (seen
          ? `seen in ${seen} of ${papersChecked} papers`
          : `not seen in ${papersChecked} papers`),
      frequencyLong: basisReason
        ? ''
        : (seen
          ? `Seen in ${seen} of ${papersChecked} papers checked, ${coverage.coverage_range || status.coverage_range}.`
          : `Not seen in the ${papersChecked} papers checked, ${coverage.coverage_range || status.coverage_range}.`),
      marksObserved: st.marks_observed || [],
      patterns,
      questions: linked,
      reps: linked.slice(0, 2),
    };
  });

  const weight = raw.chapter?.board_weight;
  const hasWeight = !!(row.board_weight_present && weight && Number.isFinite(Number(weight.marks)) && Number(weight.marks) > 0);

  return {
    id: chapterId(row.chapter_no),
    name: row.title || raw.chapter?.title || `Chapter ${row.chapter_no}`,
    number: row.chapter_no,
    status: 'researched',
    subjectId: row.subjectId,
    topics,
    topicCount: topics.length,
    mustCount: topics.filter((t) => t.priority === 'must').length,
    context: {
      label: status.label || `${papersChecked} papers checked`,
      papersChecked,
      range: coverage.coverage_range || status.coverage_range || '',
      gaps: Array.isArray(status.gap_sessions) ? status.gap_sessions : [],
      unverified: Array.isArray(status.unverified_sessions) ? status.unverified_sessions : [],
      provenance: coverage.corpus_provenance || {},
      boardWeight: hasWeight ? weight : null,
      textbook: raw.chapter?.textbook || null,
      note: coverage.note || '',
    },
  };
};

export async function listSubjects() {
  return subjectRows().map((s) => ({
    id: s.id,
    name: s.name,
    chapterCount: s.rows.length || s.chaptersTotal,
    // Counted from the rows, not taken from the manifest's summary field: if a
    // bundle is stale and a row flips to validated=false, the subject must stop
    // claiming it is complete.
    completeChapters: s.rows.filter(isOpenable).length,
    researched: s.rows.filter(isOpenable).length > 0,
    corpusLabel: s.corpusStatus?.label || '',
    gaps: s.corpusStatus?.gap_sessions || [],
    unverified: s.corpusStatus?.unverified_sessions || [],
    range: s.corpusStatus?.coverage_range || '',
  }));
}

export async function listChapters(subjectId) {
  const subject = subjectRows().find((s) => s.id === subjectId);
  if (!subject) return [];
  return subject.rows.map((row) => ({
    id: chapterId(row.chapter_no),
    name: row.title,
    number: row.chapter_no,
    complete: isOpenable(row),
    file: row.file || null,
    corpusLabel: row.corpus_label || '',
    gapSessions: row.gap_sessions || [],
    topics: row.subtopics ?? null,
    mustPractice: row.must_practice ?? null,
    questions: row.questions ?? null,
  }));
}

export async function getChapterTopics(subjectId, chapterIdWanted) {
  const subject = subjectRows().find((s) => s.id === subjectId);
  if (!subject) return null;
  const row = subject.rows.find((r) => chapterId(r.chapter_no) === chapterIdWanted);
  if (!isOpenable(row)) return null;
  const load = CHAPTER_FILES[`./topics/${row.file}`];
  if (!load) return null;
  const mod = await load();
  return buildChapter(mod.default || mod, row);
}
