import { jsxs as _jsxs, jsx as _jsx } from "preact/jsx-runtime";
/** Word alignment of a transcript against a reference: missed words struck through, wrong ones marked. RTL. */
export function WordAlign({ ops }) {
    return (_jsx("p", { dir: "rtl", lang: "fa", class: "fa", style: { margin: 0 }, children: ops.map((o, i) => {
            const space = i ? ' ' : '';
            if (o.op === 'ok')
                return _jsxs("span", { children: [space, o.hyp] });
            if (o.op === 'del')
                return _jsxs("span", { children: [space, _jsx("del", { style: { color: 'var(--pomegranate)' }, title: "missed", children: o.ref })] });
            if (o.op === 'ins')
                return _jsxs("span", { children: [space, _jsx("ins", { style: { color: 'var(--saffron-ink)' }, title: "extra", children: o.hyp })] });
            return (_jsxs("span", { children: [space, _jsx("mark", { style: { background: 'var(--pomegranate-soft)', color: 'var(--pomegranate)' }, title: `heard instead of «${o.ref}»`, children: o.hyp })] }));
        }) }));
}
