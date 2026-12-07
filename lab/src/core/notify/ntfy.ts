/**
 * Phone notifications through ntfy (https://ntfy.sh), decisions.md D-30.
 *
 * Bolbol has no server, and an iPhone home-screen app can't schedule a local notification, so the
 * evening nudge is a message *scheduled on ntfy* (`X-Delay`) under a fixed sequence ID. Every time
 * the app syncs it replaces that message (same sequence ID) or cancels it (DELETE), so the nudge
 * only arrives if today's habits are still undone. The learner subscribes to a random topic in the
 * free ntfy app. Messages carry no learning data unless the learner opts in to milestone details.
 */

export const NTFY_SERVER = 'https://ntfy.sh';
export const NUDGE_IDS = ['bolbol-nudge-1', 'bolbol-nudge-2'] as const;

export interface NotifySettings {
  /** Random topic the phone subscribes to; acts as the password, so it's long. */
  topic?: string;
  server: string;
  /** Send a notification when a milestone is reached. */
  milestones: boolean;
  /** Name the milestone in the notification (otherwise a generic line). */
  details: boolean;
  /** Evening nudge when today's habits aren't started. */
  nudge: boolean;
  /** London time, HH:MM. */
  nudgeTime: string;
  /** Times (ms) of the nudges ntfy currently holds, so a sync only calls out when they change. */
  scheduled?: number[];
}

export const DEFAULT_NOTIFY: NotifySettings = { server: NTFY_SERVER, milestones: true, details: false, nudge: true, nudgeTime: '20:00' };

/** A topic nobody will guess: `bolbol-` and 20 random base32 characters (100 bits). */
export function newTopic(): string {
  const a = 'abcdefghijkmnpqrstuvwxyz23456789';
  return `bolbol-${[...crypto.getRandomValues(new Uint8Array(20))].map((b) => a[b % 32]).join('')}`;
}

/** Minutes east of UTC that London is at a given instant (0 in winter, 60 in summer). */
function londonOffsetMin(at: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!);
  return Math.round((asUtc - Math.floor(at / 60000) * 60000) / 60000);
}

/** The instant that is `hhmm` on London date `date` (YYYY-MM-DD). */
export function londonAt(date: string, hhmm: string): number {
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number];
  const [h, mi] = hhmm.split(':').map(Number) as [number, number];
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  return guess - londonOffsetMin(guess - londonOffsetMin(guess) * 60000) * 60000;
}

function addDays(date: string, n: number): string {
  const t = new Date(`${date}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

/**
 * The next two evenings a nudge should arrive, if nothing changes. Tonight counts only if today
 * has no habit yet and the nudge time hasn't passed (with 1 minute to spare); otherwise tomorrow and
 * the day after. Two are queued so a nudge still comes if the app isn't opened for a day.
 */
export function nudgeTimes(today: string, todayDone: boolean, hhmm: string, now = Date.now()): number[] {
  const tonight = londonAt(today, hhmm);
  const first = !todayDone && tonight > now + 60_000 ? today : addDays(today, 1);
  return [londonAt(first, hhmm), londonAt(addDays(first, 1), hhmm)];
}

export const NUDGE_TEXT = [
  { title: 'Bolbol · یه کم فارسی؟', body: "Nothing ticked today yet. Five minutes counts: one phrase review or two lines in Daftar." },
  { title: 'Bolbol · never miss twice', body: "Yesterday slipped by. One small habit tonight keeps your streak alive." },
] as const;

type Fetch = typeof fetch;

export interface Message { title: string; body: string; at?: number; sequenceId?: string; click?: string }

/** Publish one message (scheduled if `at` is given). Throws with a readable message on failure. */
export async function publish(n: Pick<NotifySettings, 'server' | 'topic'>, msg: Message, f: Fetch = fetch): Promise<void> {
  if (!n.topic) throw new Error('Set up phone notifications first.');
  // JSON publishing (POST to the server root) keeps Persian titles intact; HTTP headers can't carry them.
  const body: Record<string, string> = { topic: n.topic, title: msg.title, message: msg.body };
  if (msg.at) body.delay = String(Math.floor(msg.at / 1000));
  if (msg.sequenceId) body.sequence_id = msg.sequenceId;
  if (msg.click) body.click = msg.click;
  const res = await f(`${n.server}/`, { method: 'POST', body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`ntfy answered ${res.status}${res.status === 429 ? ' (too many messages; try later)' : ''}.`);
}

/** Cancel a scheduled message. A 404 (already sent or never scheduled) is fine. */
export async function cancel(n: Pick<NotifySettings, 'server' | 'topic'>, sequenceId: string, f: Fetch = fetch): Promise<void> {
  if (!n.topic) return;
  const res = await f(`${n.server}/${encodeURIComponent(n.topic)}/${encodeURIComponent(sequenceId)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new Error(`ntfy answered ${res.status}.`);
}

/**
 * Bring ntfy's queued nudges in line with today. Returns the new `scheduled` value to store, or
 * undefined when nothing needed to change. Network errors propagate so the caller can retry later.
 */
export async function syncNudges(n: NotifySettings, today: string, todayDone: boolean, click: string | undefined, now = Date.now(), f: Fetch = fetch): Promise<number[] | undefined> {
  const want = n.topic && n.nudge ? nudgeTimes(today, todayDone, n.nudgeTime, now) : [];
  const have = n.scheduled ?? [];
  if (want.length === have.length && want.every((t, i) => t === have[i])) return undefined;
  if (!want.length) {
    for (const id of NUDGE_IDS) await cancel(n, id, f);
    return [];
  }
  for (const [i, at] of want.entries()) {
    await publish(n, { ...NUDGE_TEXT[i]!, at, sequenceId: NUDGE_IDS[i], click }, f);
  }
  return want;
}
