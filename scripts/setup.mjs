// Creates api/.venv and installs the Python packages. It needs Python 3.12 or later.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const api = path.resolve(import.meta.dirname, '..', 'api');
const run = (command, args) => spawnSync(command, args, { cwd: api, stdio: 'inherit' }).status === 0;
const bin = process.platform === 'win32' ? path.join('.venv', 'Scripts', 'python.exe') : path.join('.venv', 'bin', 'python');

if (!existsSync(path.join(api, bin)) && !['python3', 'python'].some((python) => run(python, ['-m', 'venv', '.venv']))) {
  console.error('Python wasn’t found. Install Python 3.12 or later and try again.');
  process.exit(1);
}
process.exit(run(path.join(api, bin), ['-m', 'pip', 'install', '--quiet', '-r', 'requirements-dev.txt']) ? 0 : 1);
