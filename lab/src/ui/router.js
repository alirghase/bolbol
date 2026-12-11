import { signal } from '@preact/signals';
/**
 * Hash routes (#/today, #/tool/debrief). Bolbol lives in a sub-folder of GitHub Pages and the
 * repository may be renamed, so routes never depend on the path (decisions.md, D-13).
 */
function current() {
    const h = location.hash.replace(/^#/, '');
    return h.startsWith('/') ? h : '/today';
}
export const route = signal(current());
addEventListener('hashchange', () => {
    route.value = current();
    scrollTo(0, 0);
});
export function go(path) {
    location.hash = path;
}
