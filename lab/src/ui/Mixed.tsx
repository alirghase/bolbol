/**
 * An English line with Persian bits in it (rules, hints). Each Persian run gets its own
 * isolated <bdi lang="fa"> so punctuation and brackets around it stay in place (CLAUDE.md, rule 4).
 */
const RUN = /([؀-ۿ‌][؀-ۿ‌\s،؛؟]*[؀-ۿ‌]|[؀-ۿ])/g;

export function Mixed({ text }: { text: string }) {
  const parts = text.split(RUN);
  return <>{parts.map((p, i) => (i % 2 ? <bdi key={i} lang="fa" class="fa">{p}</bdi> : p))}</>;
}
