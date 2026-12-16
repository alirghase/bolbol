import type { ToolSlug } from '../db/types';

/** Tools behind the daily habits are never blocked by the 90% pause (docs/core/claude.md, Budget). */
/** 'exam' is Sara's monthly test (D-46): the plan's gate on the 9th must run even when the month is tight. */
export const ESSENTIAL: ToolSlug[] = ['debrief', 'daftar', 'sara', 'use-it', 'exam'];

export function isEssential(tool: ToolSlug): boolean {
  return ESSENTIAL.includes(tool);
}
