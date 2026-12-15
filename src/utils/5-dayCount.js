// A study day holds lectures and practice blocks. Only a lecture is a lecture:
// counting practice as one makes a day with two lectures and two practices read
// as "4 lectures", which makes a consistent plan look inconsistent.
export const isPracticeItem = (item) => Boolean(item) && item.kind === 'practice';

export const dayCountParts = (rows = []) => {
  const lectures = rows.filter((row) => !isPracticeItem(row)).length;
  const practices = rows.filter(isPracticeItem).length;
  const parts = [];
  if (lectures) parts.push(`${lectures} lecture${lectures === 1 ? '' : 's'}`);
  if (practices) parts.push(`${practices} practice${practices === 1 ? '' : 's'}`);
  return parts;
};

export const dayCountLabel = (rows = []) => dayCountParts(rows).join(' · ');

export const dayCountPhrase = (rows = []) => {
  const parts = dayCountParts(rows);
  if (parts.length < 2) return parts[0] || '';
  return `${parts[0]} and ${parts[1]}`;
};
