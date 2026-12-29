// Copies the SQLite WASM file used by the Cloudflare API Worker into cloudflare/.
// The Worker imports it as a compiled WebAssembly module (Workers cannot compile
// WASM from bytes at runtime).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'node_modules/sql.js/dist/sql-wasm.wasm');
const outFile = path.join(root, 'cloudflare/sql-wasm.wasm');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.copyFileSync(source, outFile);
console.log(`[cf-wasm] copied sql-wasm.wasm (${fs.statSync(outFile).size} bytes) to cloudflare/`);
