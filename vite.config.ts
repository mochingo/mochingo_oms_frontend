import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const path = (file: string) => fileURLToPath(new URL(file, import.meta.url));

/** Writes `sw.js` with the list of files of this build, so that the installed app opens without a connection. */
const serviceWorker = (): Plugin => ({
  name: 'oms-service-worker',
  apply: 'build',
  enforce: 'post',
  generateBundle(_options, bundle) {
    const built = Object.keys(bundle).filter((f) => f.startsWith('assets/')).sort();
    const files = ['/', ...[...built, ...readdirSync(path('./public'))].map((f) => `/${f}`)];
    const code = readFileSync(path('./pwa/sw.js'), 'utf8');
    const hash = createHash('sha256').update(code).update(files.join()).update(readFileSync(path('./index.html')));
    for (const f of readdirSync(path('./public'))) hash.update(readFileSync(path(`./public/${f}`)));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: code.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(files)) });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  resolve: { alias: { '@': path('./src') } },
  server: { port: 5174, strictPort: true },
  preview: { port: 4174 },
});
