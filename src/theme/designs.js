// Four design languages. Each one is a token set plus its own component
// variants in designs.css; nothing here swaps a colour on a shared layout.
export const DESIGNS = [
  { id: 'classic', name: 'Classic', blurb: 'The look that is live today, kept as-is.' },
  { id: 'studio', name: 'Studio', blurb: 'Clean surfaces, one loud card, quiet meta.' },
  { id: 'cinematic', name: 'Cinematic', blurb: 'Near-black, amber glow, rows as film credits.' },
  { id: 'editorial', name: 'Editorial', blurb: 'Warm paper, serif, ruled type, no corners.' },
  { id: 'aurora', name: 'Aurora', blurb: 'Gradient mesh, glass panels, luminous edges.' },
];

export const DESIGN_IDS = DESIGNS.map((d) => d.id);

export const PAGES = [
  { id: 'today', name: 'Today' },
  { id: 'routine', name: 'Routine' },
  { id: 'calendar', name: 'Calendar' },
  { id: 'schedule', name: 'Schedule' },
  { id: 'subjects', name: 'Subjects' },
  { id: 'stats', name: 'Statistics' },
  { id: 'chapters', name: 'Chapters' },
  { id: 'arena', name: 'Study Arena' },
  { id: 'settings', name: 'Settings' },
];

export const resolveDesign = (designByPage, designDefault, page) => {
  const picked = designByPage && designByPage[page];
  if (picked && DESIGN_IDS.includes(picked)) return picked;
  return DESIGN_IDS.includes(designDefault) ? designDefault : 'aurora';
};
