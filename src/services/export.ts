import { listSignalMoments } from './signals';
import { formatDayHeading } from '../utils/dates';
import type { JournalEntry, PhotoAttachment, PromptItem, RawSignalInput } from '../types';

export interface ExportableDay
  extends Partial<Omit<JournalEntry, 'date' | 'signals' | 'prompts' | 'photo'>> {
  date: string;
  signals?: RawSignalInput | null;
  prompts?: Array<Pick<PromptItem, 'id' | 'question'>>;
  photo?: (Pick<PhotoAttachment, 'capturedAt'> & Partial<Omit<PhotoAttachment, 'capturedAt'>>) | null;
}

export function entryToMarkdown(day: ExportableDay): string {
  const tags = Array.isArray(day.eveningTags) ? day.eveningTags : [];
  const frontmatter = [
    '---',
    'type: journal',
    `date: ${day.date}`,
    `mood: ${day.mood || ''}`,
    `tags: [${tags.map((t) => `"${String(t).replace(/"/g, '\\"')}"`).join(', ')}]`,
    `ping_time: "${day.pingTime || ''}"`,
    '---'
  ].join('\n');

  const lines: string[] = [frontmatter, '', `# ${formatDayHeading(day.date)}`, ''];

  const moments = listSignalMoments(day.signals);
  if (moments.length > 0) {
    lines.push('## Moments');
    for (const m of moments) {
      lines.push(`- ${m.label}`);
    }
    lines.push('');
  }

  const promptEntries = (day.prompts || [])
    .map((p) => {
      const ans = Array.isArray(day.answers?.[p.id]) ? day.answers[p.id] : [];
      return ans.length > 0 ? `- **${p.question}** ${ans.join(', ')}` : null;
    })
    .filter((entry): entry is string => Boolean(entry));

  if (promptEntries.length > 0) {
    lines.push('## Check-in');
    lines.push(...promptEntries);
    lines.push('');
  }

  if (day.note && day.note.trim()) {
    lines.push('## Margin note');
    lines.push(day.note.trim());
    lines.push('');
  }

  if (day.photo) {
    lines.push('## Photo moment');
    lines.push(
      `- Captured at ${day.photo.capturedAt}${day.photo.caption ? `: ${day.photo.caption}` : ''}`
    );
    lines.push('');
  }

  return `${lines.join('\n').trim()}\n`;
}

export function allEntriesToMarkdown(days?: readonly ExportableDay[] | null): string {
  const logged = [...(days || [])]
    .filter((d) => d.savedAt || d.mood || d.note || d.photo)
    .sort((a, b) => b.date.localeCompare(a.date));

  return logged.map((d) => entryToMarkdown(d)).join('\n---\n\n');
}

export function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
