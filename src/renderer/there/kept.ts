const PREFIX = 'spalestudio.there.';
const SHARED = new Set(['spale_lang', 'spale.theme']);

function scoped(real: Storage, id: string): Storage {
  const mine = `${PREFIX}${id}.`;
  const keys = () => Object.keys(real).filter((key) => key.startsWith(mine));
  return {
    get length() { return keys().length; },
    key: (at) => keys()[at]?.slice(mine.length) ?? null,
    getItem: (key) => real.getItem(SHARED.has(key) ? key : mine + key),
    setItem: (key, value) => { if (!SHARED.has(key)) real.setItem(mine + key, value); },
    removeItem: (key) => { if (!SHARED.has(key)) real.removeItem(mine + key); },
    clear: () => { for (const key of keys()) real.removeItem(key); },
  };
}

export function keepApart(id: string): void {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    let real: Storage;
    try { real = window[name]; } catch { continue; }
    Object.defineProperty(window, name, { configurable: true, value: scoped(real, id) });
  }
  Object.defineProperty(window, 'BroadcastChannel', { configurable: true, value: undefined });
}
