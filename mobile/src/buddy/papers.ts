/**
 * Past paper links (PapaCambridge and Cambridge's own site), the same list as js/buddy.js `pastPapers`.
 * Links only: the papers themselves are not copied into the app. Update both files together.
 */
const PAPA = 'https://pastpapers.papacambridge.com/papers/caie/';
const SUBJECTS: Record<'2210' | '0478', { name: string; slug: string; official: string; sessions: string[] }> = {
  '2210': {
    name: 'O Level Computer Science 2210', slug: 'o-level-computer-science-2210',
    official: 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-o-level-computer-science-2210/',
    sessions: ['2026-may-june', '2025-oct-nov', '2025-may-june', 'computer-science-22102024-oct-nov', '2024-may-june', '2023-oct-nov', '2023-may-june', '2022-oct-nov', '2022-may-june', '2021-oct-nov', '2021-may-june', '2020-oct-nov', 'may-june-2020', '2019-oct-nov', '2019-may-june', '2018-oct-nov', '2018-may-june', '2017-nov', '2017-jun', '2016-nov', '2016-jun', '2015-nov', '2015-jun'],
  },
  '0478': {
    name: 'IGCSE Computer Science 0478', slug: 'igcse-computer-science-0478',
    official: 'https://www.cambridgeinternational.org/programmes-and-qualifications/cambridge-igcse-computer-science-0478/',
    sessions: ['2026-may-june', '2026-march', '2025-oct-nov', '2025-may-june', '2025-march', '2024-oct-nov', '2024-may-june', '2024-march', '2023-oct-nov', '2023-may-june', '2023-march', '2022-oct-nov', '2022-may-june', '2022-march', '2021-oct-nov', '2021-may-june', '2021-march', '2020-oct-nov', 'may-june-2020', '2020-march', '2019-oct-nov', '2019-may-june', '2019-march', '2018-oct-nov', '2018-may-june', '2018-march', '2017-nov', '2017-jun', '2017-mar', '2016-nov', '2016-jun', '2015-oct-nov', '2015-jun'],
  },
};

function sessionInfo(slug: string) {
  const year = (slug.match(/20\d\d/) || [''])[0];
  const kind = /oct|nov/.test(slug) ? 'nov' : /mar/.test(slug) ? 'mar' : 'jun';
  const label = { nov: 'Oct/Nov', mar: 'Feb/March', jun: 'May/June' }[kind];
  return { year, kind, label: `${year} ${label}` };
}

export const isPaperQuery = (s: string) => /past ?papers?|papa ?cambridge|exam papers?|mark ?schemes?|\bqp\b|\bms\b.*20\d\d|specimen/i.test(s);

/** Markdown with links to past papers. Understands "0478", "O Level", a year and a session in the question. */
export function pastPapers(q: string): string {
  const s = q.toLowerCase();
  let subs: ('2210' | '0478')[] = [];
  if (/0478|igcse/.test(s)) subs.push('0478');
  if (/2210|o ?level/.test(s)) subs.push('2210');
  if (!subs.length) subs = ['2210', '0478'];
  const year = (s.match(/20\d\d/) || [null])[0];
  const kind = /oct|nov|winter/.test(s) ? 'nov' : /march|feb|\bmar\b/.test(s) ? 'mar' : /may|june|summer|\bmj\b|m\/j/.test(s) ? 'jun' : null;
  const out = ['Here are past papers to practise with.'];
  for (const id of subs) {
    const sub = SUBJECTS[id];
    let list = sub.sessions.map((slug) => ({ slug, ...sessionInfo(slug) }));
    if (year) list = list.filter((x) => x.year === year);
    if (kind) list = list.filter((x) => x.kind === kind);
    if (!year && !kind) list = list.slice(0, 4);
    let block = `**${sub.name}**`;
    if (list.length) block += '\n' + list.map((x) => `- [${x.label}](${PAPA}${sub.slug}-${x.slug})`).join('\n');
    else block += "\nI don't have a link for that session. Try the full list below.";
    block += `\n- [All years](${PAPA}${sub.slug}) · [By topic](${PAPA}${sub.slug}-topical-past-papers) · [Cambridge site](${sub.official})`;
    out.push(block);
  }
  out.push('Pseudocode questions are in **Paper 2**. Files ending **qp** are question papers and **ms** are mark schemes. Want to practise in here? Tap **Practice question**, or **Use my question** to load a question you have.');
  return out.join('\n\n');
}
