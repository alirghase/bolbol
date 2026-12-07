/**
 * A little bolbol (white-eared bulbul) on a branch: the app's mascot, drawn here so it ships no image.
 * Colours come from theme tokens so it sits warmly in light and dark (design.md §7).
 */
export function Bird({ size = 56 }: { size?: number }) {
  return (
    <svg class="bird" width={size} height={size} viewBox="0 0 56 56" role="img" aria-label="Bolbol, a nightingale">
      <path d="M3 47 Q24 41 53 45" fill="none" stroke="var(--bird-branch)" stroke-width="2.6" stroke-linecap="round" />
      <ellipse cx="11" cy="41.5" rx="4" ry="2" transform="rotate(-25 11 41.5)" fill="var(--bird-leaf)" />
      <ellipse cx="46" cy="40.5" rx="4" ry="2" transform="rotate(20 46 40.5)" fill="var(--bird-leaf)" />
      <path d="M38 33 L53 40 L50 43 L37 38 Z" fill="var(--bird-tail)" />
      <ellipse cx="29" cy="33" rx="12.5" ry="10" fill="var(--bird-body)" />
      <ellipse cx="27" cy="36.5" rx="8" ry="6" fill="var(--bird-belly)" />
      <ellipse cx="38.5" cy="39" rx="3.2" ry="2.1" fill="#e9b949" />
      <path d="M31 30 Q37 28 41 33" fill="none" stroke="var(--bird-wing)" stroke-width="1.6" stroke-linecap="round" />
      <path d="M17 15 L20 9 L23 14 Z" fill="var(--bird-head)" />
      <circle cx="21" cy="21" r="8" fill="var(--bird-head)" />
      <ellipse cx="23.5" cy="23.5" rx="3.2" ry="2.3" fill="#fffaf2" />
      <circle cx="18.6" cy="19.6" r="1.9" fill="#fffaf2" />
      <circle cx="18.3" cy="19.6" r="1.1" fill="#1b1410" />
      <path d="M13.6 20.6 L8.8 22 L13.6 23.2 Z" fill="#d99a32" />
      <path d="M26 42.5 L25 46 M31 42.5 L31 46" stroke="var(--bird-branch)" stroke-width="1.4" stroke-linecap="round" />
    </svg>
  );
}
