// A browser may keep this page for ten minutes after a deploy (GitHub Pages
// says so in its headers), and then starts the build before. So the title
// screen asks the server which build is current, and reloads once if this
// isn't it. Never during a run, the intro, AI Play or an open notebook.

import { betaPauseHost } from '../src/systems/PauseSystem.js';
import { GAME_STATES } from '../src/game/GameConfig.js';
import { isAiPlayOn } from './ai-play.js';

const TRIED_KEY = 'pure-rogue-reloaded-for';
const bundleOf = doc => doc.querySelector('script[type="module"][src]')?.getAttribute('src');

function onUntouchedTitle() {
  const host = betaPauseHost();
  const state = host?.game.stateMachine.getCurrentState();
  return !!host && !host.isPaused() && !isAiPlayOn() && !host.game.introAnimationStarted && !host.game.screenFade &&
    (state === GAME_STATES.TITLE || state === GAME_STATES.ARCADE_DEMO);
}

async function checkBuild() {
  if (!onUntouchedTitle()) return;
  try {
    // 'reload' also replaces the browser's kept copy, so the reload below gets it.
    const answer = await fetch(location.pathname, { cache: 'reload' });
    if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
    const current = bundleOf(new DOMParser().parseFromString(await answer.text(), 'text/html'));
    if (!current || current === bundleOf(document)) return;
    // Two servers that disagree must not make a reload loop: if this page is
    // itself the reload for that build, leave it. A later visit may try again
    // (the browser keeps several copies, and can bring an old one back).
    const isReload = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    if ((isReload && sessionStorage.getItem(TRIED_KEY) === current) || !onUntouchedTitle()) return;
    sessionStorage.setItem(TRIED_KEY, current);
    location.reload();
  } catch (error) {
    console.warn('[fresh-build] could not check for a newer build:', error);
  }
}

if (import.meta.env.PROD) {
  // The game isn't on its title yet when this file runs.
  const untilTitle = setInterval(() => {
    if (!onUntouchedTitle()) return;
    clearInterval(untilTitle);
    checkBuild();
  }, 250);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkBuild(); });
}
