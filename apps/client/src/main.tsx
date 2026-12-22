import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { Bundle } from './persist';
import { onSfx, soundState, startSound } from './audio/player';
import { listenForButtons } from './audio/cues';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import './styles.css';

function start(data: unknown): void {
  startSound();
  window.__sound = { state: soundState, onSfx };
  listenForButtons();
  const el = document.getElementById('root')!;
  createRoot(el).render(<StrictMode><App initial={(data ?? {}) as Bundle} /></StrictMode>);
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
