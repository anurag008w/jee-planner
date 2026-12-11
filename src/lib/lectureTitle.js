// Lecture naming: one place that turns a raw lecture record into the
// headline / source / range / chips the UI shows. Imported lecture data packs
// everything into `topic` ("PW one-shot video part 1/2 (0:00 - 2:11 of 4:22) |
// 7 marks A-tier Hard"), which makes the source louder than the subject. Here
// the subject leads and the rest becomes quiet metadata.
// A title the student typed always wins (see store: lectureTitles).

const PART_RE = /\bpart\s+(\d+)\s*\/\s*(\d+)/i;
const RANGE_RE = /(\d{1,2}:\d{2}(?::\d{2})?)\s*[-\u2013\u2014]\s*(\d{1,2}:\d{2}(?::\d{2})?)(?:\s*of\s*(\d{1,2}:\d{2}(?::\d{2})?))?/i;
const MARKS_RE = /\b(\d+)\s*marks?\b/i;
const TIER_RE = /\b([A-Za-z])-?\s*tier\b/i;
const DIFFS = ['hard', 'medium', 'easy', 'moderate'];

function cleanFaculty(name) {
  return String(name || '')
    .replace(/\((?:youtube|yt|pw app|app)\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// Parse a raw topic string into its pieces. Anything we do not recognise stays
// in `rest` so an unusual topic still shows up as a headline rather than
// vanishing.
export function parseTopic(lecture) {
  const raw = String((lecture && (lecture.topic || lecture.title)) || '').trim();
  const out = {
    raw,
    source: '',
    part: '',
    partTotal: '',
    range: '',
    rangeStart: '',
    rangeEnd: '',
    rangeTotal: '',
    marks: '',
    tier: '',
    difficulty: '',
    oneShot: /one[-\s]?shot/i.test(raw),
    rest: '',
  };
  if (!raw) return out;

  let s = raw;

  const pm = s.match(PART_RE);
  if (pm) {
    out.part = pm[1];
    out.partTotal = pm[2];
    s = s.replace(PART_RE, ' ');
  }

  const rm = s.match(RANGE_RE);
  if (rm) {
    out.rangeStart = rm[1];
    out.rangeEnd = rm[2];
    out.rangeTotal = rm[3] || '';
    out.range = rm[3] ? `${rm[1]} - ${rm[2]} of ${rm[3]}` : `${rm[1]} - ${rm[2]}`;
    s = s.replace(RANGE_RE, ' ');
  }

  const mm = s.match(MARKS_RE);
  if (mm) {
    out.marks = `${mm[1]} marks`;
    s = s.replace(MARKS_RE, ' ');
  }

  const tm = s.match(TIER_RE);
  if (tm) {
    out.tier = `${tm[1].toUpperCase()}-tier`;
    s = s.replace(TIER_RE, ' ');
  }

  const dm = s.match(new RegExp(`\\b(${DIFFS.join('|')})\\b`, 'i'));
  if (dm) {
    out.difficulty = dm[1].charAt(0).toUpperCase() + dm[1].slice(1).toLowerCase();
    s = s.replace(new RegExp(`\\b${dm[1]}\\b`, 'i'), ' ');
  }

  // Whatever is left is the source ("PW one-shot video"), minus separators.
  out.source = s
    .replace(/[|·•]+/g, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,;:/.\u2013\u2014-]+|[\s,;:/.\u2013\u2014-]+$/g, '')
    .trim();

  // If the source line is nothing but "video"/"lecture" filler, drop it.
  if (/^(video|lecture|part|pw)$/i.test(out.source)) out.source = '';

  return out;
}

function chapterOf(lecture) {
  return String((lecture && (lecture.chapterName || lecture.chapter)) || '').trim();
}

// Topics imported from the PW scrape carry the whole source/part/range/marks
// string. Those get rebuilt into the "<chapter> - Lec <n> (...)" shape the other
// batches use. A normal human topic is shown exactly as it is stored.
const RAW_TOPIC_RE = /one[-\s]?shot video|\(\s*\d{1,2}:\d{2}\s*[-\u2013]\s*\d{1,2}:\d{2}|\|\s*\d+\s*marks/i;
export function isRawTopic(lecture) {
  return RAW_TOPIC_RE.test(String((lecture && (lecture.topic || lecture.title)) || ''));
}

// What the student sees as the name of the lecture.
export function lectureHeadline(lecture, customTitle) {
  const custom = String(customTitle || '').trim();
  if (custom) return custom;

  const stored = String((lecture && (lecture.topic || lecture.title)) || '').trim();
  if (stored && !isRawTopic(lecture)) return stored;

  const p = parseTopic(lecture);
  const chapter = chapterOf(lecture);

  // Real subject words left over in the topic after stripping the noise.
  const rest = p.source && !/^pw\b/i.test(p.source) ? p.source : '';
  const base = chapter || rest || (lecture && lecture.topic) || (lecture && lecture.title) || 'Lecture';

  const kind = p.oneShot ? 'One Shot' : '';
  const part = p.part ? `Part ${p.part}${p.partTotal ? `/${p.partTotal}` : ''}` : '';

  let name = base;
  if (kind && !new RegExp(kind, 'i').test(name)) name += ` - ${kind}`;
  if (part) name += ` (${part})`;
  return name;
}

// The quiet source line under the headline.
export function lectureSource(lecture) {
  const faculty = cleanFaculty(lecture && lecture.facultyName);
  if (faculty) return faculty;
  const p = parseTopic(lecture);
  return p.oneShot ? 'One shot video' : p.source;
}

// Small chips: the time range, then marks, then difficulty. Values come from
// the lecture record when it carries them, else from a legacy raw topic.
export function lectureChips(lecture) {
  const p = parseTopic(lecture);
  const chips = [];
  const range = String((lecture && lecture.timings) || '').trim() || p.range;
  if (range) chips.push({ kind: 'range', label: range });
  const marks = String((lecture && lecture.marks) || '').trim() || p.marks;
  if (marks) chips.push({ kind: 'marks', label: marks });
  const level = String((lecture && lecture.level) || '').trim() || [p.tier, p.difficulty].filter(Boolean).join(' ');
  if (level) chips.push({ kind: 'difficulty', label: level });
  return chips;
}

// Search haystack: what is on screen plus the raw import string, so both
// "rotational" and "one-shot" find the same lecture.
export function lectureSearchText(lecture, customTitle) {
  const parts = [
    customTitle || '',
    lectureHeadline(lecture, customTitle),
    lectureSource(lecture),
    chapterOf(lecture),
    (lecture && (lecture.topic || lecture.title)) || '',
    (lecture && lecture.subject) || '',
    (lecture && lecture.facultyName) || '',
    (lecture && lecture.chemistryBranch) || '',
  ];
  return parts.join(' ').toLowerCase();
}

// The one time fact a row shows: where the lecture ends and how long it is.
export function lectureTime(lecture) {
  // The record carries the range in `timings`; a legacy raw topic carries it
  // inside the string. Read both, the same way the chips do.
  const raw = String((lecture && lecture.timings) || '').trim() || parseTopic(lecture).range;
  const m = raw.match(RANGE_RE);
  if (m) return m[3] ? `${m[2]}/${m[3]}` : m[2];
  return raw;
}
