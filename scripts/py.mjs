// Runs the API's own Python from any shell: node scripts/py.mjs -m pytest
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const api = path.resolve(import.meta.dirname, '..', 'api');
const python = [path.join(api, '.venv', 'Scripts', 'python.exe'), path.join(api, '.venv', 'bin', 'python')].find(existsSync);
if (!python) {
  console.error('The Python environment is missing. Run "npm run setup" first.');
  process.exit(1);
}
const { status } = spawnSync(python, process.argv.slice(2), { cwd: api, stdio: 'inherit' });
process.exit(status ?? 1);
