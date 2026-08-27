import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Dynamic import won't work easily for TS - inline minimal test by reading and checking structure
const __dirname = dirname(fileURLToPath(import.meta.url));

const files = [
  'verification_results_no_email.json',
  'verification_apps_script_format.json',
];

for (const f of files) {
  const data = JSON.parse(readFileSync(join(__dirname, f), 'utf-8'));
  const keys = Object.keys(data);
  const arr = data.records ?? data.results ?? (Array.isArray(data) ? data : null);
  console.log(`${f}: top keys=[${keys.join(', ')}] records=${arr?.length ?? 'NONE'}`);
}

console.log('Run npm run build to verify TypeScript parser compiles.');
