import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { Bundle } from './persist';
import { onSfx, soundState, startSound } from './audio/player';
import { listenForButtons } from './audio/cues';
import './styles.css';
import './menus.css';

function start(data: unknown): void {
  startSound();
  for (const w of [400, 700]) void document.fonts?.load?.(`${w} 10px "Velvet 7"`); // ready before the first bubble is measured
  window.__sound = { state: soundState, onSfx };
  listenForButtons();
  const el = document.getElementById('root')!;
  createRoot(el).render(<StrictMode><App initial={(data ?? {}) as Bundle} /></StrictMode>);
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
