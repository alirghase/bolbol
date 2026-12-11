/**
 * The learner's Supabase project for sync (D-38). Both values are public by design: the publishable
 * key only lets a signed-in account read its own rows (row-level security) and write through
 * push_records(), which accepts only accounts in sync_owners. Another learner's build would point
 * these at their own project.
 */
export const SYNC_CONFIG = {
    url: 'https://wbwznxszfbohabhuokin.supabase.co',
    publishableKey: 'sb_publishable_1TP0B2iO1g8CBp34ww5JKQ_U8oo8odY',
    /** Where the email confirmation link lands. */
    siteUrl: 'https://alirghase.github.io/bolbol/',
};
