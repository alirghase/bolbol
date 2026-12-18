import type { ErrorType } from '../fa/taxonomy';
import type { FamilyId } from '../milestones/defs';
import type { NotifySettings } from '../notify/ntfy';
import type { FamilyMember } from '../plan/mission-cards';

export type Route = 'correct' | 'generate' | 'converse' | 'extract' | 'gloss' | 'coach';

export type KeyName = 'anthropic' | 'openai' | 'azureSpeech';

/** The last result of a key's Test button, shown as its status in Settings. Cleared when the key changes. */
export interface KeyCheck { ok: boolean; at: number; message: string }

export interface Settings {
  keys: { anthropic?: string; openai?: string; azureSpeech?: { key: string; region: string } };
  keyChecks?: Partial<Record<KeyName, KeyCheck>>;
  /** Copy the Claude key to the learner's other signed-in devices through sync (D-47). On unless switched off. */
  shareClaudeKey?: boolean;
  transcriber: 'bridge' | 'openai' | 'azure';
  bridgeUrl: string;
  /** Pairing code the bridge prints when it starts; required so other sites can't use it. */
  bridgeToken?: string;
  models: Partial<Record<Route, string>>;
  ttsVoice: 'fa-IR-DilaraNeural' | 'fa-IR-FaridNeural' | 'browser';
  redactNames: string[];
  friendName?: string;
  consents: { who: string; at: number }[];
  dailyNew: number;
  weeklyFocus: ErrorType[];
  showFinglish: boolean;
  monthlyBudgetUsd: number;
  /** Sara Voice's own monthly cap, inside the credit (US$). Sara stops at it; raise it here. */
  saraCapUsd: number;
  /** Send a spoken turn to Sara as soon as it's transcribed; off = check the text first. */
  saraAutoSend: boolean;
  creditCycleDay: number;
  timezone: 'Europe/London';
  /** Milestones: families switched off, and when each step was reached (step id → ms). */
  milestones?: { off: FamilyId[]; reached: Record<string, number>; seeded?: boolean };
  /** Phone notifications through ntfy (D-31). */
  notify?: NotifySettings;
  /** Family Map (missions plan): relations only, never names. Each relative makes a mission scene theirs. */
  family?: FamilyMember[];
}

export const DEFAULT_SETTINGS: Settings = {
  keys: {},
  transcriber: 'openai',
  bridgeUrl: 'http://localhost:8765',
  models: {},
  ttsVoice: 'browser',
  redactNames: [],
  consents: [],
  dailyNew: 20,
  weeklyFocus: [],
  showFinglish: false,
  monthlyBudgetUsd: 100,
  saraCapUsd: 20,
  saraAutoSend: true,
  creditCycleDay: 26,
  timezone: 'Europe/London',
};
