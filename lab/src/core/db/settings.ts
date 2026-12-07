import type { ErrorType } from '../fa/taxonomy';
import type { FamilyId } from '../milestones/defs';
import type { NotifySettings } from '../notify/ntfy';

export type Route = 'correct' | 'generate' | 'converse' | 'extract' | 'gloss';

export type KeyName = 'anthropic' | 'openai' | 'azureSpeech';

/** The last result of a key's Test button, shown as its status in Settings. Cleared when the key changes. */
export interface KeyCheck { ok: boolean; at: number; message: string }

export interface Settings {
  keys: { anthropic?: string; openai?: string; azureSpeech?: { key: string; region: string } };
  keyChecks?: Partial<Record<KeyName, KeyCheck>>;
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
  creditCycleDay: number;
  timezone: 'Europe/London';
  /** Milestones: families switched off, and when each step was reached (step id → ms). */
  milestones?: { off: FamilyId[]; reached: Record<string, number>; seeded?: boolean };
  /** Phone notifications through ntfy (D-30). */
  notify?: NotifySettings;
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
  creditCycleDay: 26,
  timezone: 'Europe/London',
};
