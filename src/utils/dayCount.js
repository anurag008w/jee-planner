// A study day holds lectures and other blocks: practice, textbook and revision.
// Only a lecture is a lecture. Counting the rest as lectures makes a day with two
// lectures and two practices read as "4 lectures", and the plan look inconsistent.
const kindOf = (item) => (item && item.kind) || 'lecture';

const LABELS = {
  practice: ['practice', 'practices'],
  study: ['textbook', 'textbook'],
  revision: ['revision', 'revision'],
};

export const isPracticeItem = (item) => kindOf(item) === 'practice';

export const dayCountParts = (rows = []) => {
  const counts = {};
  rows.forEach((row) => { const k = kindOf(row); counts[k] = (counts[k] || 0) + 1; });
  const parts = [];
  if (counts.lecture) parts.push(`${counts.lecture} lecture${counts.lecture === 1 ? '' : 's'}`);
  ['practice', 'study', 'revision'].forEach((k) => {
    if (!counts[k]) return;
    const [one, many] = LABELS[k];
    parts.push(`${counts[k]} ${counts[k] === 1 ? one : many}`);
  });
  return parts;
};

export const dayCountLabel = (rows = []) => dayCountParts(rows).join(' · ');

export const dayCountPhrase = (rows = []) => {
  const parts = dayCountParts(rows);
  if (parts.length < 2) return parts[0] || '';
  return `${parts[0]} and ${parts[1]}`;
};
