import type { RowData } from '../../shared/logProtocol';
import { call } from '../lib/rpc';

/** e.g. `2026/3/20, 17:00` (24-hour, local time). */
export function formatDate(sec: number) {
  const d = new Date(sec * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** One line of copied commit text: subject, author (with "*" when committer differs) and date. */
export function commitSummary(r: RowData, preferCommitDate: boolean) {
  const author = r.an + (r.an !== r.cn ? '*' : '');
  const date = formatDate(preferCommitDate ? r.ct : r.at);
  return `${r.s}  ${author}  ${date}`;
}

/** Copies selected commit messages (one per line) to the clipboard. */
export function copyCommitMessages(rows: RowData[], preferCommitDate: boolean) {
  if (!rows.length) return;
  void call('copy', rows.map(r => commitSummary(r, preferCommitDate)).join('\n'));
}
