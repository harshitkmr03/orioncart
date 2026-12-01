import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const unitDir = join(process.cwd(), 'tests', 'unit');
const files = readdirSync(unitDir)
    .filter((name) => name.endsWith('.test.mjs') || name.endsWith('.test.js'))
    .map((name) => join(unitDir, name));

if (files.length === 0) {
    console.log('No unit test files found.');
    process.exit(0);
}

const result = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(result.status ?? 1);
