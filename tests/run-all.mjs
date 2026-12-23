import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAcademicsMediaCsvTests } from './integration/academics-media-csv.test.mjs';
import { runAdminAndRbacTests } from './integration/admin-and-rbac.test.mjs';
import { runAuthAndOtpTests } from './integration/auth-and-otp.test.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const args = new Set(process.argv.slice(2));
const isWindows = process.platform === 'win32';

function runCommand(label, cwd, cmdArgs) {
  console.log(`\n>>> ${label}`);
  const result = isWindows
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `npm ${cmdArgs.join(' ')}`], {
        cwd,
        stdio: 'inherit',
      })
    : spawnSync('npm', cmdArgs, {
        cwd,
        stdio: 'inherit',
      });
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? 1}`);
  }
}

async function main() {
  const runLiveOnly = args.has('--live');

  if (!runLiveOnly) {
    runCommand('Backend unit tests (Vitest)', path.join(rootDir, 'backend'), ['test']);
    runCommand('Frontend unit tests (Vitest)', path.join(rootDir, 'makeshift'), ['test']);
  }

  if (runLiveOnly || args.has('--all')) {
    await runAuthAndOtpTests();
    await runAdminAndRbacTests();
    await runAcademicsMediaCsvTests();
  }

  console.log('\nAll requested EduPulse test suites passed.');
}

main().catch((err) => {
  console.error('\nTest runner failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
