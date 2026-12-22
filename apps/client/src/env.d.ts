/// <reference types="vite/client" />
declare const __BUILD_ID__: string;
interface Window {
  claude?: { hot?: { data?: unknown; ready?: (cb: (data: unknown) => void) => void; snapshot?: (fn: () => unknown) => void } };
  __hustle?: Record<string, unknown>;
  __sound?: Record<string, unknown>;
}
