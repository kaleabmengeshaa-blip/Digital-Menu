import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.VERCEL_ENV !== 'production') {
  console.log('Skipping production database migrations outside Vercel Production.');
  process.exit(0);
}

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const prismaCli = resolve(projectRoot, 'node_modules', 'prisma', 'build', 'index.js');

execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
  cwd: projectRoot,
  stdio: 'inherit',
});
