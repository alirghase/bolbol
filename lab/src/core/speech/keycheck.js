import { db } from '../db/schema';
import { ulid } from '../db/id';
import { azureTranscriber } from './providers';
import { TranscribeError } from './types';
/** Azure regions are lower-case names with no spaces, like uksouth or westeurope. */
export function cleanRegion(region) {
    return region.trim().toLowerCase().replace(/[\s_-]+/g, '');
}
/** One second of quiet 16 kHz mono WAV, made on the device: enough to call fast transcription for real. */
export function quietWav(seconds = 1, rate = 16_000) {
    const n = seconds * rate;
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF');
    v.setUint32(4, 36 + n * 2, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    str(36, 'data');
    v.setUint32(40, n * 2, true);
    // A very soft 220 Hz hum rather than digital silence, so the service treats it as real audio.
    for (let i = 0; i < n; i++)
        v.setInt16(44 + i * 2, Math.round(200 * Math.sin((2 * Math.PI * 220 * i) / rate)), true);
    return new Blob([buf], { type: 'audio/wav' });
}
const REGION_HELP = 'In the Azure portal, open your Speech resource, then Keys and Endpoint: copy "Location/Region" exactly (for example uksouth).';
/**
 * The Azure Test button: first checks key and region with the token endpoint (free), then sends one
 * second of quiet audio to fast transcription, the call Speaking and Debrief use, so a region that
 * doesn't offer it or blocks browsers shows up now rather than after a recording.
 */
export async function checkAzureKey(key, regionIn) {
    const at = Date.now();
    const fail = (message) => ({ ok: false, at, message });
    key = key.trim();
    const region = cleanRegion(regionIn);
    if (!key)
        return fail('Paste your key first.');
    if (!region)
        return fail(`Add your region too. ${REGION_HELP}`);
    let res;
    try {
        res = await fetch(`https://${region}.api.cognitive.microsoft.com/sts/v1.0/issueToken`, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': key } });
    }
    catch {
        return fail(`Couldn't reach Azure in "${region}". Check your connection and the region name. ${REGION_HELP}`);
    }
    if (res.status === 401 || res.status === 403)
        return fail(`Azure refused this key for region "${region}". Either the key was mistyped or it belongs to a resource in another region. ${REGION_HELP}`);
    if (res.status === 404)
        return fail(`"${region}" isn't an Azure region. ${REGION_HELP}`);
    if (!res.ok)
        return fail(`Azure answered ${res.status}. Try again in a minute.`);
    const t = azureTranscriber(key, region);
    try {
        await t.transcribe(quietWav());
    }
    catch (e) {
        if (!(e instanceof TranscribeError))
            return fail(e instanceof Error ? e.message : String(e));
        if (e.kind === 'unsupported' && /tier|sku|\bF0\b|not (supported|available)|quota/i.test(e.message))
            return fail(`The key works, but this resource can't use fast transcription (${e.message.slice(0, 120)}). In the Azure portal, change the resource's pricing tier to Standard S0, or create one in another region.`);
        // Any other 400 means the service heard us and only disliked the test audio: the path works.
        if (e.kind !== 'unsupported') {
            if (e.kind === 'key')
                return fail('The key works, but fast transcription refused it. Check the resource is a Speech resource (not Translator or Language).');
            if (e.kind === 'network' || /\b404\b/.test(e.message))
                return fail(`The key works, but fast transcription isn't available from "${region}" in a browser. Create the Speech resource in another region, such as westeurope or eastus, and paste that key and region.`);
            return fail(`The key works, but fast transcription failed: ${e.message}`);
        }
    }
    await db.apiLog.add({ id: ulid(), at, tool: 'manual', provider: 'azure', model: 'fast-transcription key test', audioSec: 1, costUsd: 0, ok: true });
    return { ok: true, at, message: 'Working. Speaking mode will measure your pauses and speed with Azure, and Debrief can tell you and your friend apart.' };
}
/** The OpenAI Test button: lists models, which costs nothing. */
export async function checkOpenAIKey(key) {
    const at = Date.now();
    key = key.trim();
    if (!key)
        return { ok: false, at, message: 'Paste your key first.' };
    let res;
    try {
        res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } });
    }
    catch {
        return { ok: false, at, message: "Couldn't reach OpenAI. Check your connection and try again." };
    }
    if (res.status === 401)
        return { ok: false, at, message: 'OpenAI refused this key. Create a new one at platform.openai.com, API keys, and paste it again.' };
    if (res.status === 429)
        return { ok: false, at, message: 'The key works, but the account has no credit or is rate-limited. Check Billing at platform.openai.com.' };
    if (!res.ok)
        return { ok: false, at, message: `OpenAI answered ${res.status}. Try again in a minute.` };
    return { ok: true, at, message: 'Working. Short recordings can be transcribed with OpenAI.' };
}
