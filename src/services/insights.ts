import { formatLongDate } from '../utils/dates';
import type { JournalEntry, PhotoAttachment, RawSignalInput } from '../types';

export interface InsightDay extends Partial<Omit<JournalEntry, 'date' | 'signals' | 'photo'>> {
  date: string;
  signals?: RawSignalInput | null;
  photo?: Partial<PhotoAttachment> | null;
}

export function computePersonalInsights(days?: readonly InsightDay[] | null): string[] {
  const list = Array.isArray(days) ? days : [];
  const logged = list.filter((d) => d.savedAt || d.mood || d.note);
  const insights: string[] = [];

  if (logged.length === 0) {
    return ['Log a couple of days to start seeing quiet patterns here.'];
  }

  const activeDays = logged.filter(
    (d) => Boolean(d.signals?.health?.workout) || (Number(d.signals?.health?.steps) || 0) >= 8000
  );
  if (activeDays.length > 0) {
    const positiveActive = activeDays.filter(
      (d) => d.mood === 'Light' || d.mood === 'Steady'
    ).length;
    insights.push(
      `On days with a workout or 8,000+ steps, you logged Light or Steady ${positiveActive} out of ${activeDays.length} ${activeDays.length === 1 ? 'time' : 'times'}.`
    );
  }

  const wellSlept = logged.filter((d) => (Number(d.signals?.health?.sleepHours) || 0) >= 7.5);
  if (wellSlept.length > 0) {
    const lightCount = wellSlept.filter((d) => d.mood === 'Light').length;
    insights.push(
      `With 7.5h+ of sleep, you felt Light ${lightCount} out of ${wellSlept.length} ${wellSlept.length === 1 ? 'day' : 'days'}.`
    );
  }

  const heavyMeetingDays = logged.filter(
    (d) => (Number(d.signals?.google?.meetingsCount) || 0) >= 3
  );
  if (heavyMeetingDays.length > 0) {
    const avgHrs = (
      heavyMeetingDays.reduce((s, d) => s + (Number(d.signals?.google?.meetingHours) || 0), 0) /
      heavyMeetingDays.length
    ).toFixed(1);
    insights.push(`On busier calendar days (3+ meetings), meetings averaged ${avgHrs}h.`);
  }

  const listeningDays = logged.filter(
    (d) => (Number(d.signals?.spotify?.listeningMinutes) || 0) > 0
  );
  if (listeningDays.length > 0) {
    const vibes = listeningDays
      .map((d) => d.signals?.spotify?.topVibe)
      .filter((vibe): vibe is string => Boolean(vibe));
    if (vibes.length > 0) {
      insights.push(`Recent listening leaned toward ${[...new Set(vibes)].slice(0, 3).join(', ')}.`);
    }
  }

  return insights.slice(0, 4);
}

export function buildWeeklyDigestMarkdown(days?: readonly InsightDay[] | null): string {
  const sorted = [...(days || [])]
    .filter((d) => d.savedAt || d.mood || d.note || d.photo)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7);

  if (sorted.length === 0) {
    return '# Weekly digest\n\nNo logged days yet.\n';
  }

  const first = formatLongDate(sorted[0].date);
  const last = formatLongDate(sorted[sorted.length - 1].date);
  const insights = computePersonalInsights(sorted);

  const lines: string[] = [
    '---',
    'type: journal-digest',
    `from: ${sorted[0].date}`,
    `to: ${sorted[sorted.length - 1].date}`,
    '---',
    '',
    `# Weekly digest (${first} to ${last})`,
    '',
    '## Patterns',
    ...insights.map((i) => `- ${i}`),
    '',
    '## Days',
    ...sorted.map((d) => {
      const mood = d.mood ? ` (${d.mood})` : '';
      const note = d.note ? `: ${d.note.trim()}` : '';
      return `- **${formatLongDate(d.date)}**${mood}${note}`;
    }),
    ''
  ];

  return `${lines.join('\n')}\n`;
}
