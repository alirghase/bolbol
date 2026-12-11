import { jsx as _jsx } from "preact/jsx-runtime";
import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import './ui/theme.css';
import { App } from './app';
import { initSettings } from './ui/state';
import { watchMilestones } from './ui/milestones';
import { applyAppearance } from './ui/appearance';
import { startAutoSync, syncTick } from './core/sync';
applyAppearance();
initSettings().finally(() => {
    render(_jsx(App, {}), document.getElementById('app'));
    watchMilestones();
    startAutoSync();
});
// Settings can arrive from another device: re-read them after a sync changed something.
syncTick.subscribe((n) => { if (n)
    void initSettings(); });
// autoUpdate: new versions install and take over on their own. Also check hourly,
// because an installed app can stay open for days without a navigation.
registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
        if (reg)
            setInterval(() => void reg.update(), 60 * 60 * 1000);
    },
});
