import { useEffect, useState } from 'preact/hooks';
import { settings, updateSettings } from '../../ui/state';
import { Recorder } from '../../ui/Recorder';
import { WordAlign } from '../../ui/WordAlign';
import { availableTranscribers, audioDuration } from '../../core/speech';
import { wer } from '../../core/metrics/wer';
import type { SessionRow } from '../../core/db';
import { CLIP_KINDS, pastTests, runTest, saveTest, summarise, summaryMarkdown, type ClipKind, type ProviderResult, type TestAnalysis } from './logic';

const pct = (x?: number) => (x === undefined ? '–' : `${Math.round(x * 100)}%`);

export function TranscribeTest() {
  const providers = availableTranscribers(settings.value);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [duration, setDuration] = useState<number | undefined>();
  const [kind, setKind] = useState<ClipKind>('monologue');
  const [name, setName] = useState('');
  const [reference, setReference] = useState('');
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ProviderResult[] | null>(null);
  const [history, setHistory] = useState<SessionRow[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => { pastTests().then(setHistory); }, []);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  const onAudio = async (b: Blob) => {
    setAudio(b);
    setResults(null);
    setAudioUrl(URL.createObjectURL(b));
    setDuration(await audioDuration(b));
    if (b instanceof File && !name) setName(b.name.replace(/\.[^.]+$/, ''));
  };

  const run = async () => {
    if (!audio) return;
    setBusy(true);
    const r = await runTest(audio, providers, reference, hint);
    setResults(r);
    const analysis: TestAnalysis = { kind, name: name || CLIP_KINDS[kind], durationSec: duration, results: r };
    await saveTest(analysis, reference);
    setHistory(await pastTests());
    setBusy(false);
  };

  const summary = summarise(history);
  const copy = async () => {
    await navigator.clipboard.writeText(summaryMarkdown(summary));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <section class="card stack">
        <h2>Which service hears you best?</h2>
        <p class="small" style={{ margin: 0 }}>
          Fast, colloquial Persian is hard for speech-to-text, and every tool that listens to you depends on it. Run the same clip through each service you have a key for, and compare.
        </p>
        <ol class="small muted" style={{ margin: 0, paddingInlineStart: 20 }}>
          <li>Record or upload a clip. Aim for 5: two of you talking alone, one chat with your friend, a Majid excerpt and a fast podcast.</li>
          <li>Paste what was really said (your friend can write or correct it). Without it you can still compare by eye.</li>
          <li>Run, then check the scores. Lower word error rate is better.</li>
        </ol>
        {providers.length === 0 && (
          <div class="banner">Add an OpenAI or Azure Speech key, or set up the local bridge, in <a href="#/settings">Settings</a> first. Two or more make it a real comparison.</div>
        )}
        {providers.length > 0 && <p class="small muted" style={{ margin: 0 }}>Will test: {providers.map((p) => p.label).join(' · ')}</p>}
      </section>

      <section class="card stack">
        <h2>1 · The clip</h2>
        <Recorder onAudio={onAudio} />
        {audioUrl && <audio controls src={audioUrl} style={{ inlineSize: '100%' }} />}
        {audio && <p class="small muted" style={{ margin: 0 }}>{(audio.size / 1024 / 1024).toFixed(1)} MB{duration ? ` · ${Math.round(duration)} s` : ''}. It is sent only to the services above, and not kept by Bolbol.</p>}
        <label class="field">What is it?
          <select value={kind} onChange={(e) => setKind(e.currentTarget.value as ClipKind)}>
            {Object.entries(CLIP_KINDS).map(([k, v]) => <option value={k}>{v}</option>)}
          </select>
        </label>
        <label class="field">Name (optional)
          <input type="text" value={name} onInput={(e) => setName(e.currentTarget.value)} placeholder="e.g. Sunday chat" />
        </label>
      </section>

      <section class="card stack">
        <h2>2 · What was really said</h2>
        <textarea dir="rtl" lang="fa" class="fa" value={reference} onInput={(e) => setReference(e.currentTarget.value)}
          placeholder="سلام، خوبی؟ دیروز رفتم خونه‌ی مامانم…" />
        <label class="field">Names or topic words (optional)
          <input type="text" dir="auto" value={hint} onInput={(e) => setHint(e.currentTarget.value)} placeholder="Helps OpenAI spell names right" />
        </label>
        <button class="btn" disabled={!audio || busy || providers.length === 0} onClick={run}>
          {busy ? 'Transcribing…' : `Run ${providers.length || ''} service${providers.length === 1 ? '' : 's'}`}
        </button>
      </section>

      {results && (
        <section class="card stack">
          <h2>3 · Results</h2>
          {results.map((r) => (
            <div class="stack" style={{ borderBlockStart: '2px solid var(--line)', paddingBlockStart: 10 }}>
              <div class="row">
                <b class="grow">{r.label}</b>
                {r.wer && <span class={`pill ${r.wer.wer < 0.2 ? 'ready' : r.wer.wer < 0.4 ? 'next' : 'planned'}`}>WER {pct(r.wer.wer)}</span>}
                <span class="small muted">{(r.ms / 1000).toFixed(1)} s</span>
              </div>
              {r.error ? <div class="error-box">{r.error}</div> : (
                <>
                  {r.wer ? <WordAlign ops={wer(reference, r.text ?? '').align} /> : <p class="fa" dir="rtl" lang="fa" style={{ margin: 0 }}>{r.text}</p>}
                  <p class="small muted" style={{ margin: 0 }}>
                    {r.wer && `${r.wer.s} wrong, ${r.wer.d} missed, ${r.wer.i} extra of ${r.wer.n} words. `}
                    Word timings: {r.words ? 'yes' : 'no'}. Speakers told apart: {r.speakers > 1 ? `yes (${r.speakers})` : 'no'}.
                  </p>
                </>
              )}
            </div>
          ))}
          {results.some((r) => r.wer) && (
            <p class="small muted" style={{ margin: 0 }}>
              <del style={{ color: 'var(--pomegranate)' }}>struck</del> = missed, <mark style={{ background: 'var(--pomegranate-soft)', color: 'var(--pomegranate)' }}>marked</mark> = heard wrong, <ins style={{ color: 'var(--saffron-ink)' }}>underlined</ins> = extra.
              Check whether your own mistakes survived: a service that "fixes" your grammar hides exactly what Debrief needs to find.
            </p>
          )}
        </section>
      )}

      {summary.length > 0 && (
        <section class="card stack">
          <h2>All your tests ({history.length} {history.length === 1 ? "clip" : "clips"})</h2>
          <table class="small" style={{ inlineSize: '100%', borderCollapse: 'collapse' }}>
            <thead><tr style={{ textAlign: 'start' }}><th style={{ textAlign: 'start' }}>Service</th><th>Mean WER</th><th>Word times</th><th>Failed</th><th /></tr></thead>
            <tbody>
              {summary.map((s) => (
                <tr style={{ borderBlockStart: '1px solid var(--line)' }}>
                  <td>{s.label}</td>
                  <td style={{ textAlign: 'center' }}>{pct(s.meanWer)}{s.scored ? ` (${s.scored})` : ''}</td>
                  <td style={{ textAlign: 'center' }}>{s.words ? '✓' : '–'}</td>
                  <td style={{ textAlign: 'center' }}>{s.failures}</td>
                  <td style={{ textAlign: 'end' }}>
                    {settings.value.transcriber === s.provider ? <span class="pill ready">Default</span> : (
                      <button class="btn ghost small" style={{ padding: '4px 10px' }} onClick={() => updateSettings({ transcriber: s.provider })}>Use</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button class="btn ghost" onClick={copy}>{copied ? 'Copied' : 'Copy results as a table'}</button>
          <p class="small muted" style={{ margin: 0 }}>Paste the table into a message to me and I'll record it in the project's decisions (D-05).</p>
        </section>
      )}
    </>
  );
}
