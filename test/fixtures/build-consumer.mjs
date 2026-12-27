import fict from '@fictjs/vite-plugin';
import path from 'node:path';
import { build } from 'vite';

const entry = globalThis.process.argv[2];
const root = path.dirname(entry);
await build({
  root,
  configFile: false,
  logLevel: 'error',
  plugins: [fict({ strictGuarantee: true })],
  build: {
    lib: { entry, formats: ['es'], fileName: () => 'app.mjs' },
    minify: false
  }
});
