import type { ComponentChildren } from 'preact';

/** Wrap every Persian run: sets dir="rtl", lang="fa" and the Persian font (CLAUDE.md, rule 4). */
export function FaText({ children, as = 'span', class: cls }: { children: ComponentChildren; as?: 'span' | 'div' | 'p'; class?: string }) {
  const Tag = as;
  return (
    <Tag dir="rtl" lang="fa" class={`fa${cls ? ` ${cls}` : ''}`}>
      {children}
    </Tag>
  );
}
