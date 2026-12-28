import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const res = spawnSync(process.execPath, [path.join(here, 'source', 'build.mjs'), ...(args.length ? args : ['--min'])], { stdio: 'inherit' });
process.exit(res.status ?? 1);
