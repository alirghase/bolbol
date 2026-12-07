import type { ComponentChildren, CSSProperties } from 'preact';

/** Wrap every Persian run: sets dir="rtl", lang="fa" and the Persian font (CLAUDE.md, rule 4). */
export function FaText({ children, as = 'span', class: cls, style }: {
  children: ComponentChildren; as?: 'span' | 'div' | 'p'; class?: string; style?: CSSProperties;
}) {
  const Tag = as;
  return (
    <Tag dir="rtl" lang="fa" class={`fa${cls ? ` ${cls}` : ''}`} style={style}>
      {children}
    </Tag>
  );
}
