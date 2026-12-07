import type { ErrorType } from '../fa/taxonomy';

export type Route = 'correct' | 'generate' | 'converse' | 'extract' | 'gloss';

export interface Settings {
  keys: { anthropic?: string; openai?: string; azureSpeech?: { key: string; region: string } };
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
