import Papa from 'papaparse';

const headers = ['Lane Txn ID', 'Tag/Plate #', 'Posted Date', 'Agency', 'Entry Plaza',
  'Exit Plaza', 'Class', 'Date', 'Time', 'Amount', 'Post Txn Balance'];

export function readEzpassCsv(text) {
  const parsed = Papa.parse(text.replace(/^\uFEFF/, ''), {
    header: true, transformHeader: value => value.trim(), skipEmptyLines: 'greedy',
  });
  const missing = headers.filter(header => !parsed.meta.fields?.includes(header));
  if (missing.length) throw new Error('Choose a Posted Date transaction CSV. Missing columns: ' + missing.join(', '));
  if (Object.keys(parsed.meta.renamedHeaders || {}).length) throw new Error('The CSV has duplicate column names. Export a fresh copy.');
  if (parsed.errors.length) throw new Error('CSV format error: ' + parsed.errors[0].message);
  if (!parsed.data.length) throw new Error('The CSV contains no transactions.');
  const rows = parsed.data.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value.trim()])));
  const observed = new Map();
  for (const [index, row] of rows.entries()) {
    const lane = row['Lane Txn ID'];
    if (!lane) continue;
    const details = JSON.stringify(headers.filter(h => h !== 'Post Txn Balance').map(h => row[h]));
    if (observed.has(lane) && observed.get(lane) !== details) {
      throw new Error('Conflicting entries for lane ID ' + lane + ' at data row ' + (index + 1) + '. Review the original export.');
    }
    observed.set(lane, details);
  }
  return rows;
}
