import { buildOfflinePrompts } from '../services/prompts';
import type { JournalEntry } from '../types';

type SampleDaySeed = Omit<JournalEntry, 'daySnapshot' | 'prompts' | 'promptSource'>;

function makeSvgPhoto(
  title: string,
  subtitle: string,
  bgTop: string,
  bgBottom: string,
  accent: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560" width="800" height="560">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bgTop}" />
      <stop offset="100%" stop-color="${bgBottom}" />
    </linearGradient>
  </defs>
  <rect width="800" height="560" fill="url(#sky)" />
  <circle cx="620" cy="140" r="68" fill="${accent}" opacity="0.28" />
  <path d="M0 390 Q210 330 420 385 T800 365 L800 560 L0 560 Z" fill="${accent}" opacity="0.22" />
  <path d="M0 445 Q260 400 510 445 T800 430 L800 560 L0 560 Z" fill="${accent}" opacity="0.34" />
  <rect x="44" y="44" width="240" height="56" rx="8" fill="#ffffff" opacity="0.82" />
  <text x="64" y="70" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="#1f2922">${title}</text>
  <text x="64" y="90" font-family="system-ui, sans-serif" font-size="13" fill="#4b5a50">${subtitle}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEMO_SNAP_IMAGES: Record<'desk' | 'walk' | 'coffee' | 'rain', string> = {
  desk: makeSvgPhoto('Late afternoon light', 'Sample snap: warm desk corner', '#f3ede0', '#dfebd8', '#3f624d'),
  walk: makeSvgPhoto('Evening canal walk', 'Sample snap: 17:40', '#d8e4ec', '#c5d8cb', '#2f4c3b'),
  coffee: makeSvgPhoto('Morning filter coffee', 'Sample snap: 09:18', '#efe6d8', '#e3d5c3', '#6b5344'),
  rain: makeSvgPhoto('Rain on the window', 'Sample snap: 19:12', '#d7dfe5', '#bac9d2', '#3a5160')
};

export const TODAY_DATE = '2026-11-26';

export function createInitialSampleDays(): JournalEntry[] {
  const days: SampleDaySeed[] = [
    {
      date: '2026-11-20',
      signals: {
        date: '2026-11-20',
        google: {
          meetingsCount: 5,
          meetingHours: 4.0,
          events: ['Sprint retro', 'Roadmap review'],
          bookings: []
        },
        spotify: {
          listeningMinutes: 35,
          topVibe: 'electronic',
          artists: ['Bicep', 'Caribou']
        },
        health: {
          sleepHours: 5.9,
          workout: '',
          steps: 4100
        }
      },
      mood: 'Drained',
      answers: {
        energy: ['Drained'],
        pace: ['Rushed'],
        highlights: ['Wrapped up the week']
      },
      eveningTags: ['Screen-heavy', 'Early night'],
      note: 'Too many back-to-back calls left little headroom. Turned off notifications at 19:00 and read.',
      pingTime: '19:08',
      photo: {
        dataUrl: DEMO_SNAP_IMAGES.rain,
        caption: 'Rain on the window after signing off',
        capturedAt: '19:12'
      },
      savedAt: '2026-11-20T21:15:00Z'
    },
    {
      date: '2026-11-21',
      signals: {
        date: '2026-11-21',
        google: {
          meetingsCount: 0,
          meetingHours: 0,
          events: [],
          bookings: ['Borough Market coffee at 10:30']
        },
        spotify: {
          listeningMinutes: 110,
          topVibe: 'indie folk',
          artists: ['Bon Iver', 'Nick Drake']
        },
        health: {
          sleepHours: 8.4,
          workout: 'Long canal walk (65 min)',
          steps: 13400
        }
      },
      mood: 'Light',
      answers: {
        energy: ['Light'],
        pace: ['Unrushed'],
        highlights: ['Borough Market coffee at 10:30', 'Long canal walk']
      },
      eveningTags: ['Moved my body', 'Got outside', 'Cooked well'],
      note: 'Slow Saturday morning with filter coffee and a long walk along the canal. Felt completely reset.',
      pingTime: '11:22',
      photo: null,
      savedAt: '2026-11-21T22:05:00Z'
    },
    {
      date: '2026-11-22',
      signals: {
        date: '2026-11-22',
        google: {
          meetingsCount: 0,
          meetingHours: 0,
          events: [],
          bookings: ['Sunday roast with family at 13:30']
        },
        spotify: {
          listeningMinutes: 75,
          topVibe: 'ambient',
          artists: ['Brian Eno', 'Ryuichi Sakamoto']
        },
        health: {
          sleepHours: 7.9,
          workout: '',
          steps: 7200
        }
      },
      mood: 'Steady',
      answers: {
        energy: ['Steady'],
        pace: ['Unrushed'],
        highlights: ['Sunday roast with family at 13:30']
      },
      eveningTags: ['Social', 'Quiet evening', 'Good sleep'],
      note: 'Easy Sunday afternoon with family and zero screen time until evening.',
      pingTime: '14:40',
      photo: null,
      savedAt: '2026-11-22T21:30:00Z'
    },
    {
      date: '2026-11-23',
      signals: {
        date: '2026-11-23',
        google: {
          meetingsCount: 4,
          meetingHours: 3.5,
          events: ['Weekly planning', 'Design review'],
          bookings: []
        },
        spotify: {
          listeningMinutes: 65,
          topVibe: 'ambient',
          artists: ['Nils Frahm', 'Ólafur Arnalds']
        },
        health: {
          sleepHours: 6.2,
          workout: '',
          steps: 5400
        }
      },
      mood: 'Steady',
      answers: {
        energy: ['Steady'],
        pace: ['A bit stretched'],
        highlights: ['Finished on time', 'Ambient soundtrack helped']
      },
      eveningTags: ['Screen-heavy', 'Early night'],
      note: 'Busy Monday on paper, but keeping the evening quiet helped.',
      pingTime: '16:14',
      photo: {
        dataUrl: DEMO_SNAP_IMAGES.desk,
        caption: 'Late afternoon light by the desk',
        capturedAt: '16:18'
      },
      savedAt: '2026-11-23T21:10:00Z'
    },
    {
      date: '2026-11-24',
      signals: {
        date: '2026-11-24',
        google: {
          meetingsCount: 2,
          meetingHours: 1.5,
          events: ['1:1 catch-up'],
          bookings: ['Bouldering session at 18:30']
        },
        spotify: {
          listeningMinutes: 42,
          topVibe: 'indie folk',
          artists: ['Khruangbin', 'Phoebe Bridgers']
        },
        health: {
          sleepHours: 7.6,
          workout: 'Bouldering (55 min)',
          steps: 9800
        }
      },
      mood: 'Light',
      answers: {
        energy: ['Light'],
        pace: ['Focused'],
        highlights: ['Bouldering session at 18:30', 'Got outside for a walk']
      },
      eveningTags: ['Moved my body', 'Good sleep'],
      note: 'Good balance today. Leaving the laptop shut after 18:00 made a clear difference.',
      pingTime: '17:38',
      photo: {
        dataUrl: DEMO_SNAP_IMAGES.walk,
        caption: 'Walking over to the climbing gym',
        capturedAt: '17:42'
      },
      savedAt: '2026-11-24T21:45:00Z'
    },
    {
      date: '2026-11-25',
      signals: {
        date: '2026-11-25',
        google: {
          meetingsCount: 1,
          meetingHours: 0.5,
          events: ['Morning stand-up'],
          bookings: ['Dinner with Sam at 19:30']
        },
        spotify: {
          listeningMinutes: 90,
          topVibe: 'jazz',
          artists: ['Bill Evans', 'Yussef Dayes']
        },
        health: {
          sleepHours: 8.1,
          workout: 'Morning run (25 min)',
          steps: 11200
        }
      },
      mood: 'Light',
      answers: {
        energy: ['Light'],
        pace: ['Unrushed'],
        highlights: ['Dinner with Sam at 19:30', 'Got outside for a walk']
      },
      eveningTags: ['Social', 'Cooked or ate well'],
      note: 'Uninterrupted morning for deep work and an easy evening out.',
      pingTime: '09:15',
      photo: {
        dataUrl: DEMO_SNAP_IMAGES.coffee,
        caption: 'Quiet first cup before stand-up',
        capturedAt: '09:18'
      },
      savedAt: '2026-11-25T22:20:00Z'
    },
    {
      date: '2026-11-26',
      signals: {
        date: '2026-11-26',
        google: {
          meetingsCount: 3,
          meetingHours: 2.0,
          events: ['Architecture sync', 'Product triage'],
          bookings: ['Pottery class at 19:00']
        },
        spotify: {
          listeningMinutes: 50,
          topVibe: 'lo-fi',
          artists: ['Floating Points', 'Four Tet']
        },
        health: {
          sleepHours: 7.4,
          workout: 'Lunchtime walk (30 min)',
          steps: 8400
        }
      },
      mood: '',
      answers: {},
      eveningTags: [],
      note: '',
      pingTime: '15:42',
      photo: null,
      savedAt: null
    }
  ];

  return days.map((day): JournalEntry => {
    const generated = buildOfflinePrompts(day.signals);
    return {
      ...day,
      daySnapshot: generated.daySnapshot,
      prompts: generated.prompts,
      promptSource: generated.source
    };
  });
}

export const EVENING_TAG_OPTIONS: string[] = [
  'Moved my body',
  'Got outside',
  'Quiet evening',
  'Social',
  'Screen-heavy',
  'Early night',
  'Cooked well',
  'Good focus'
];
