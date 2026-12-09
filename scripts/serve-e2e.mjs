import { rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';

const root = process.cwd();
const distDir = 'test-results/next-e2e';
const distPath = resolve(root, distDir);

if (existsSync(distPath)) {
  await rm(distPath, { recursive: true, force: true });
}

const cli = resolve(root, 'node_modules/next/dist/bin/next');
const env = {
  ...process.env,
  NEXT_DIST_DIR: distDir,
  MARPILOT_DB_PATH: resolve(root, 'test-results', 'marpilot-e2e.sqlite'),
  APP_URL: 'http://127.0.0.1:3102',
  GEMINI_API_KEY: '',
  AI_PROVIDER: '',
  AI_API_KEY: '',
  AI_MODEL: '',
  AI_BASE_URL: '',
  AI_ACCESS_PASSWORD: '',
  AI_SESSION_SECRET: '',
  UPSTASH_REDIS_REST_URL: '',
  UPSTASH_REDIS_REST_TOKEN: '',
  NEXT_TELEMETRY_DISABLED: '1',
};

const e2eDbPath = env.MARPILOT_DB_PATH;
for (const suffix of ['', '-wal', '-shm']) {
  if (existsSync(e2eDbPath + suffix)) {
    await rm(e2eDbPath + suffix, { force: true });
  }
}

const build = spawn(process.execPath, [cli, 'build', root, '--webpack'], {
  env,
  stdio: 'inherit',
  windowsHide: true,
});
const exitCode = await new Promise((resolveCode, reject) => {
  build.on('error', reject);
  build.on('exit', resolveCode);
});
if (exitCode !== 0) process.exit(Number(exitCode) || 1);

const server = spawn(
  process.execPath,
  [cli, 'start', root, '-p', '3102', '-H', '127.0.0.1'],
  { env, stdio: 'inherit', windowsHide: true }
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    server.kill();
  });
server.on('exit', (code) => process.exit(code ?? 0));
