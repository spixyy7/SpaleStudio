import { build, defineConfig, type InlineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'node:fs';
import os from 'node:os';
import ts from 'typescript';
import { i18nPlugin } from './scripts/i18n/vite-plugin.mjs';
import { analyse, candidateStrings, parse } from './scripts/i18n/messages.mjs';
import { collect, isVisibleCandidate } from './scripts/i18n/catalog.mjs';
import { isTranslatedSource, relative } from './scripts/i18n/files.mjs';

const appVersion = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'src-tauri/tauri.conf.json'), 'utf8')).version;

function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;
  if (id.endsWith('.css')) return undefined;

  const normalized = id.replace(/\\/g, '/');
  const rest = normalized.slice(normalized.lastIndexOf('/node_modules/') + '/node_modules/'.length);
  const pkg = rest.startsWith('@') ? rest.split('/').slice(0, 2).join('/') : rest.split('/')[0];

  if (pkg === 'react' || pkg === 'react-dom' || pkg === 'scheduler') return 'v-react';
  if (pkg.startsWith('@xterm/')) return 'v-xterm';
  if (pkg === 'flexlayout-react') return 'v-flexlayout';

  return undefined;
}

const normal = (p: string) => p.replace(/\\/g, '/');
const WEB_PAGE = path.resolve(__dirname, 'src/renderer/web.html');
const WEB_ENTRY = path.resolve(__dirname, 'src/web/main.tsx');

// The web link's page reuses the app's drawing components, but a few modules they import talk to the app's native
// side, which a browser does not have. In the page's own build those modules are swapped for small ones that do what
// a browser can; the app's build never sees this.
export const WEB_STAND_INS: Record<string, string> = {
  'src/renderer/stores/chat-store.ts': 'src/web/stand-ins/chat-store.ts',
  'src/renderer/lib/chat-host.ts': 'src/web/stand-ins/chat-host.ts',
  'src/renderer/lib/browser/open-url.ts': 'src/web/stand-ins/open-url.ts',
  'src/renderer/lib/permission-consent.ts': 'src/web/stand-ins/permission-consent.ts',
  'src/renderer/lib/browser-places.ts': 'src/web/stand-ins/browser-places.ts',
};
export const SWARM_STAND_INS: Record<string, string> = {
  'src/renderer/lib/swarm/controller.ts': 'src/renderer/there/stand-ins/controller.ts',
  'src/renderer/lib/swarm/role-requests.ts': 'src/renderer/there/stand-ins/role-requests.ts',
  'src/renderer/lib/swarm/workflow-runtime.ts': 'src/renderer/there/stand-ins/workflow-runtime.ts',
  'src/renderer/lib/permission-consent.ts': 'src/renderer/there/stand-ins/permission-consent.ts',
  'src/renderer/lib/browser/open-url.ts': 'src/renderer/there/stand-ins/open-url.ts',
  'src/renderer/components/terminal/TerminalPanel.tsx': 'src/renderer/there/stand-ins/TerminalPanel.tsx',
  'src/renderer/components/browser/BrowserPanel.tsx': 'src/renderer/there/stand-ins/BrowserPanel.tsx',
};
const standInFor = (file: string, all = WEB_STAND_INS): string | undefined => {
  const own = all[normal(path.relative(__dirname, file))];
  return own ? path.resolve(__dirname, own) : undefined;
};

export function standIns(all = WEB_STAND_INS): Plugin {
  return {
    name: 'spale-stand-ins',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !source.startsWith('.')) return null;
      const found = await this.resolve(source, importer, { ...options, skipSelf: true });
      const own = found && !found.external ? standInFor(found.id.split('?')[0], all) : undefined;
      return own ?? null;
    },
  };
}

function importsOf(file: string): string[] {
  const out: string[] = [];
  (function visit(node: ts.Node) {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!(ts.isImportDeclaration(node) && node.importClause?.isTypeOnly)) out.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) out.push(node.arguments[0].text);
    ts.forEachChild(node, visit);
  })(parse(file, fs.readFileSync(file, 'utf8')));
  return out;
}

function resolveSource(from: string, specifier: string): string | null {
  if (!specifier.startsWith('.')) return null;
  const base = path.resolve(path.dirname(from), specifier.replace(/\?.*$/, ''));
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    if (/\.tsx?$/.test(candidate) && fs.existsSync(candidate)) return standInFor(candidate) ?? candidate;
  }
  return null;
}

// The texts the page can show: those of every source file it is built from, and those of the files that answer its
// requests on the other computer (their refusals reach the page as sentences).
function webMessages(): Set<string> {
  const files = new Set<string>();
  const stack = [WEB_ENTRY, ...fs.readdirSync(path.resolve(__dirname, 'src/renderer/lib')).filter((name) => /^remote-.*\.ts$/.test(name)).map((name) => path.resolve(__dirname, 'src/renderer/lib', name))];
  while (stack.length) {
    const file = stack.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    if (/[\\/]src[\\/]renderer[\\/]lib[\\/]remote-[^\\/]+\.ts$/.test(file)) continue;
    for (const specifier of importsOf(file)) {
      const target = resolveSource(file, specifier);
      if (target) stack.push(target);
    }
  }
  const out = new Set<string>();
  for (const file of files) {
    if (!isTranslatedSource(file)) continue;
    const result = analyse(file, fs.readFileSync(file, 'utf8'));
    for (const message of result.messages) out.add(message.text);
    for (const candidate of candidateStrings(result, file)) if (isVisibleCandidate(candidate, relative(file))) out.add(candidate.text.trim());
  }
  return out;
}

function webLocale(): Plugin {
  let wanted: Set<string> | null = null;
  return {
    name: 'spale-web-locale',
    enforce: 'pre',
    load(id) {
      if (!/\.json\?(?:.*&)?part=web\b/.test(normal(id)) || !normal(id).includes('/src/renderer/locales/')) return null;
      const file = id.replace(/\?.*$/, '');
      this.addWatchFile(file);
      const { messages } = JSON.parse(fs.readFileSync(file, 'utf8')) as { messages: Record<string, string> };
      wanted ??= webMessages();
      return JSON.stringify(Object.fromEntries(Object.entries(messages).filter(([source]) => wanted!.has(source))));
    },
  };
}

type PageConfig = (mode: string, define: Record<string, string>, outDir: string, alone: boolean) => InlineConfig;
const webConfig: PageConfig = (mode, define, outDir, alone) => pageConfig(mode, define, outDir, alone, { web: WEB_PAGE }, [standIns(), webLocale()]);
const swarmConfig: PageConfig = (mode, define, outDir, alone) => pageConfig(mode, define, outDir, alone, { there: path.resolve(__dirname, 'src/renderer/there.html') }, [standIns(SWARM_STAND_INS)]);

function pageConfig(mode: string, define: Record<string, string>, outDir: string, alone: boolean, input: Record<string, string>, own: Plugin[]): InlineConfig {
  return {
    configFile: false,
    mode,
    root: path.resolve(__dirname, 'src/renderer'),
    base: './',
    publicDir: alone ? path.resolve(__dirname, 'src/renderer/public') : false,
    logLevel: alone ? 'info' : 'warn',
    plugins: [...own, i18nPlugin(), react()],
    define,
    resolve: { alias: { '@shared': path.resolve(__dirname, 'src/shared') } },
    build: {
      outDir,
      emptyOutDir: alone,
      sourcemap: mode !== 'production',
      rollupOptions: { input, output: { manualChunks } },
      chunkSizeWarningLimit: 900,
    },
  };
}

// The translations only the web page shows stay out of the app's own language parts, so adding them does not change
// what the app's page loads or how its files are named. The page reads them from its own part (webLocale).
function appLocaleWithoutPageTexts(): Plugin {
  let pageOnly: Set<string> | null = null;
  return {
    name: 'spale-app-locale-without-page-texts',
    enforce: 'pre',
    transform(code, id) {
      if (!/\.json\?(?:.*&)?part=(?:core|workspace)\b/.test(normal(id)) || !normal(id).includes('/src/renderer/locales/')) return null;
      pageOnly ??= new Set([...collect().values()].filter((entry) => entry.files.length > 0 && entry.files.every((file: string) => file.startsWith('src/web/'))).map((entry) => entry.text));
      const messages = JSON.parse(code) as Record<string, string>;
      return JSON.stringify(Object.fromEntries(Object.entries(messages).filter(([source]) => !pageOnly!.has(source))));
    },
  };
}

// The web link's page (Contract 2) is built after the app's page, in a pass of its own: sharing one Rollup graph
// would move the modules both pages use into shared chunks and so change what the app's page loads and how it is named.
function webPage(mode: string, define: Record<string, string>): Plugin {
  let written = false;
  let outDir = '';
  return {
    name: 'spale-web-page',
    apply: 'build',
    configResolved(config) { outDir = config.build.outDir; },
    writeBundle() { written = true; },
    async closeBundle() {
      if (!written) return;
      written = false;
      for (const page of [webConfig, swarmConfig]) await build(page(mode, define, outDir, false));
    },
  };
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

function swarmPageInDev(mode: string, define: Record<string, string>): Plugin {
  return {
    name: 'spale-swarm-page-dev',
    apply: 'serve',
    configureServer(server) {
      const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spalestudio-swarm-page-'));
      let built: Promise<unknown> | null = null;
      server.watcher.on('change', (file) => { if (/[\\/]src[\\/](renderer|shared)[\\/]/.test(file)) built = null; });
      server.httpServer?.once('close', () => fs.rmSync(outDir, { recursive: true, force: true, maxRetries: 5 }));
      server.middlewares.use((req, res, next) => {
        const name = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^\/+/, '');
        if (name !== 'there.html' && !name.startsWith('there-assets/')) { next(); return; }
        const config = swarmConfig(mode, define, outDir, false);
        built ??= build({ ...config, logLevel: 'error', build: { ...config.build, assetsDir: 'there-assets' } }).catch((failure) => { built = null; throw failure; });
        void built.then(() => {
          const file = path.resolve(outDir, name);
          if (!file.startsWith(outDir + path.sep) || !fs.existsSync(file)) { next(); return; }
          res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
          fs.createReadStream(file).pipe(res);
        }, next);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const define = {
    __SPALE_SWARM_DEBUG__: JSON.stringify(mode !== 'production'),
    __SPALE_RELEASE__: JSON.stringify('spalestudio@' + appVersion),
  };
  // The page alone, for its browser check (scripts/check-web-client-browser.cjs): faster than building the app too.
  const page = process.env.SPALE_WEB_PAGE_ONLY === '1' ? webConfig : process.env.SPALE_SWARM_PAGE_ONLY === '1' ? swarmConfig : null;
  if (page) {
    const { configFile: _none, ...alone } = page(mode, define, path.resolve(__dirname, 'dist/renderer'), true);
    return alone;
  }
  return {
    plugins: [i18nPlugin(), appLocaleWithoutPageTexts(), react(), webPage(mode, define), swarmPageInDev(mode, define)],
    define,
    root: path.resolve(__dirname, 'src/renderer'),
    base: './',
    build: {
      outDir: path.resolve(__dirname, 'dist/renderer'),
      emptyOutDir: true,
      sourcemap: mode !== 'production',
      rollupOptions: {
        input: { main: path.resolve(__dirname, 'src/renderer/index.html') },
        output: { manualChunks },
      },
      chunkSizeWarningLimit: 900,
    },
    resolve: {
      alias: {
        '@shared': path.resolve(__dirname, 'src/shared'),
      },
    },
    server: {
      port: 5180,
      strictPort: false,
    },
  };
});
