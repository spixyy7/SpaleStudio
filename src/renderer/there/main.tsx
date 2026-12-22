import { host } from './link';
import { bridge } from './bridge';
import { keepApart } from './kept';

keepApart(host.id);
Object.defineProperty(window, 'spalestudio', { configurable: true, writable: true, value: bridge });

void import('./mount').then(({ mount }) => mount());
