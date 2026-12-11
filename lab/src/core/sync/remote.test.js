import { afterEach, describe, expect, it, vi } from 'vitest';
import { accessToken, loadSession, signIn, signOut, signUp, supabaseRemote } from './remote';
const session = (expiresIn = 3600) => ({
    access_token: 'at', refresh_token: 'rt', expires_in: expiresIn, user: { id: 'u1', email: 'me@example.com' },
});
function mockFetch(...replies) {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
        calls.push({ url, init });
        const r = replies.shift() ?? { body: null };
        return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
    }));
    return calls;
}
afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
});
describe('sync remote', () => {
    it('signs in with a password and keeps the session on this device', async () => {
        const calls = mockFetch({ body: session() });
        await signIn('me@example.com', 'hunter22!');
        expect(calls[0].url).toContain('/auth/v1/token?grant_type=password');
        expect(calls[0].init.headers.apikey).toMatch(/^sb_publishable_/);
        expect(loadSession()?.user.id).toBe('u1');
    });
    it('reports that the email needs confirming after sign-up', async () => {
        mockFetch({ body: { id: 'u1', email: 'me@example.com', confirmation_sent_at: 'now' } });
        expect(await signUp('me@example.com', 'hunter22!')).toBeNull();
    });
    it('refreshes an expiring token before using it', async () => {
        mockFetch({ body: session(10) });
        await signIn('me@example.com', 'x');
        const calls = mockFetch({ body: { ...session(), access_token: 'fresh' } });
        expect(await accessToken()).toBe('fresh');
        expect(calls[0].url).toContain('grant_type=refresh_token');
    });
    it('ends the sign-in when the refresh token is refused', async () => {
        mockFetch({ body: session(10) });
        await signIn('me@example.com', 'x');
        mockFetch({ status: 400, body: { error_description: 'Invalid Refresh Token' } });
        await expect(accessToken()).rejects.toThrow('Invalid Refresh Token');
        expect(loadSession()).toBeNull();
    });
    it('pulls records after a cursor, oldest first, with the user token', async () => {
        mockFetch({ body: session() });
        await signIn('me@example.com', 'x');
        const calls = mockFetch({ body: [{ tbl: 'cards', id: 'a', mt: '5', deleted: false, data: {}, seq: '9' }] });
        const recs = await supabaseRemote.pull(7, 500);
        expect(calls[0].url).toContain('seq=gt.7&order=seq.asc&limit=500');
        expect(calls[0].init.headers.Authorization).toBe('Bearer at');
        expect(recs[0]).toMatchObject({ mt: 5, seq: 9 });
    });
    it('shows the server message when a push is refused', async () => {
        mockFetch({ body: session() });
        await signIn('me@example.com', 'x');
        mockFetch({ status: 403, body: { message: 'This account is not set up for sync yet.' } });
        await expect(supabaseRemote.push([])).rejects.toThrow('not set up for sync');
    });
    it('signs out locally even when offline', async () => {
        mockFetch({ body: session() });
        await signIn('me@example.com', 'x');
        vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
        await signOut();
        expect(loadSession()).toBeNull();
    });
});
