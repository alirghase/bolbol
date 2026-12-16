/**
 * Bolbol's line icons (docs/design.md §7): 24px grid, 1.75 stroke, round caps, currentColor.
 * Drawn here so the app ships no icon pack. Tools and tabs map to an icon by slug.
 */
const P: Record<string, string> = {
  // tabs
  today: 'M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
  practice: 'M4 19V9M9.33 19V5M14.67 19v-7M20 19V8',
  me: 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 20c0-3.3 3.6-6 8-6s8 2.7 8 6',
  key: 'M15 4a5 5 0 1 0 0 10a5 5 0 1 0 0-10zM11.5 12.5L4 20M7 17l2.5 2.5M4.5 19.5l2 2M15 7.5h.01',
  sync: 'M4 12a8 8 0 0 1 14-5.3L20 8M20 3v5h-5M20 12a8 8 0 0 1-14 5.3L4 16M4 21v-5h5',
  settings: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  // tools
  phrases: 'M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 9h6M9 13h4',
  'verb-ladder': 'M8 3v18M16 3v18M8 7h8M8 12h8M8 17h8',
  dictation: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 10h.01M12 10h.01M16 10h.01M8 14h8',
  'transcribe-test': 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  prep: 'M9 4h6M8 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-1M9 12l2 2l4-4',
  debrief: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12zM9 11h.01M12 11h.01M15 11h.01',
  daftar: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6',
  sara: 'M4 12h2M8 8v8M12 5v14M16 9v6M20 11v2',
  'say-it': 'M13 3L5 14h6l-1 7l8-11h-6z',
  exam: 'M9 4h6M8 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-1M8 11h8M8 15h5',
  mirror: 'M12 3c3.9 0 7 3.1 7 7s-3.1 7-7 7s-7-3.1-7-7s3.1-7 7-7zM12 17v4M9 21h6',
  shadow: 'M9 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM3 20c0-3 2.7-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 15c2 .6 3 2.4 3 5',
  majid: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM10 8l4 2.5L10 13zM8 21h8',
  'clip-miner': 'M6 3v6M3 6h6M14 4l6 6M12 10l-8 8a1.4 1.4 0 0 0 2 2l8-8',
  mine: 'M4 6h10M4 10h7M4 14h5M15 11a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM18 18l3 3',
  coverage: 'M12 3a9 9 0 1 0 9 9M12 3v9h9a9 9 0 0 0-9-9z',
  listening: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2zM20 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z',
  reader: 'M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z',
  'popup-reader': 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4',
  news: 'M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2zM17 9h3v9a2 2 0 0 1-2 2M8 9h5M8 13h5M8 16h3',
  register: 'M4 8h13l-3-3M20 16H7l3 3',
  'use-it': 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 12h.01',
  dashboard: 'M4 20V10M10 20V4M16 20v-7M3 20h18',
  // UI
  chevron: 'M9 6l6 6l-6 6',
  back: 'M15 6l-6 6l6 6',
  close: 'M6 6l12 12M18 6L6 18',
  star: 'M12 3.5l2.6 5.3l5.9.9l-4.3 4.1l1 5.8L12 16.9l-5.2 2.7l1-5.8l-4.3-4.1l5.9-.9z',
  sound: 'M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  play: 'M7 5v14l12-7z',
  flame: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5c0 2 1 3 2 3c0-3-1-5.5 1-8.5z',
  external: 'M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4',
  learn: 'M3 9l9-5l9 5l-9 5zM7 11v5c0 1 2.2 3 5 3s5-2 5-3v-5',
  speak: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  flag: 'M5 21V4M5 4h12l-2.5 4.5L17 13H5',
  send: 'M4 12l16-8l-6 16l-3-7zM11 13l9-9',
  stop: 'M7 7h10v10H7z',
  help: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
  replay: 'M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  dot: 'M12 11a1 1 0 1 0 0 2a1 1 0 0 0 0-2z',
};

/** Habit number → icon, for the habit list on Today. */
export const HABIT_ICON: Record<number, string> = {
  1: 'learn', 2: 'phrases', 3: 'use-it', 4: 'speak', 5: 'debrief', 6: 'listening', 7: 'daftar', 8: 'reader',
};

export function Icon({ name, size = 24, class: cls }: { name: string; size?: number; class?: string }) {
  return (
    <svg class={`ic${cls ? ` ${cls}` : ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.dot} />
    </svg>
  );
}
