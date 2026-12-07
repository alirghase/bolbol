import type { ToolSlug } from '../db/types';

/** Tools behind the daily habits are never blocked by the 90% pause (docs/core/claude.md, Budget). */
export const ESSENTIAL: ToolSlug[] = ['debrief', 'daftar', 'sara', 'use-it'];

export function isEssential(tool: ToolSlug): boolean {
  return ESSENTIAL.includes(tool);
}
