import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { Bundle } from './persist';
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-600.css';
import './styles.css';

function start(data: unknown): void {
  const el = document.getElementById('root')!;
  createRoot(el).render(<StrictMode><App initial={(data ?? {}) as Bundle} /></StrictMode>);
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
