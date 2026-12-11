import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { dueRelistens } from '../core/listen/relisten';
import { Icon } from './Icon';
/** Today: yesterday's clips to hear once more at full speed, no text (Clip Miner, User flow 5). */
export function RelistenCard() {
    const [due, setDue] = useState([]);
    useEffect(() => { dueRelistens().then(setDue).catch(() => setDue([])); }, []);
    if (!due.length)
        return null;
    return (_jsx("section", { class: "card list", "aria-label": "Re-listen", children: due.slice(0, 3).map((c) => {
            const tool = c.kind === 'dialogue' ? 'listening' : 'clip-miner';
            return (_jsxs("a", { class: "tool ready", href: `#/tool/${tool}/${c.id}/relisten`, style: { textDecoration: 'none', color: 'inherit' }, children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: "listening" }) }), _jsxs("div", { class: "grow", children: [_jsxs("div", { class: "name", children: ["Re-listen: ", _jsx("bdi", { dir: "auto", children: c.title })] }), _jsx("div", { class: "small muted", children: "Full speed, no text. How clear is it now?" })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }));
        }) }));
}
