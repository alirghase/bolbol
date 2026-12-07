import type { AlignOp } from '../core/metrics/wer';

/** Word alignment of a transcript against a reference: missed words struck through, wrong ones marked. RTL. */
export function WordAlign({ ops }: { ops: AlignOp[] }) {
  return (
    <p dir="rtl" lang="fa" class="fa" style={{ margin: 0 }}>
      {ops.map((o, i) => {
        const space = i ? ' ' : '';
        if (o.op === 'ok') return <span>{space}{o.hyp}</span>;
        if (o.op === 'del') return <span>{space}<del style={{ color: 'var(--pomegranate)' }} title="missed">{o.ref}</del></span>;
        if (o.op === 'ins') return <span>{space}<ins style={{ color: 'var(--saffron-ink)' }} title="extra">{o.hyp}</ins></span>;
        return (
          <span>{space}<mark style={{ background: 'var(--pomegranate-soft)', color: 'var(--pomegranate)' }} title={`heard instead of «${o.ref}»`}>{o.hyp}</mark></span>
        );
      })}
    </p>
  );
}
