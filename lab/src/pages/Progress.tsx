import { ToolList } from './ToolList';

export function Progress() {
  return (
    <>
      <a class="card tool ready" href="#/settings">
        <div class="icon" aria-hidden="true">⚙️</div>
        <div class="grow">
          <div class="name">Settings</div>
          <div class="small muted">API keys, budget, speech service, names to hide, backup.</div>
        </div>
      </a>
      <ToolList tab="progress" />
    </>
  );
}
