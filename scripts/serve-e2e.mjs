import { cp, mkdir, rm, symlink, lstat, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { spawn } from 'node:child_process';

const root = process.cwd();
const target = resolve(root, 'test-results', 'browser-app');
// Clean only this generated snapshot. Unlink the dependency junction before recursion.
if (dirname(target) !== resolve(root, 'test-results') || target === root)
  throw new Error('Unsafe test snapshot path');
if (
  existsSync(dirname(target)) &&
  (await lstat(dirname(target))).isSymbolicLink()
)
  throw new Error('Test results directory must not be a link');
if (existsSync(target)) {
  if ((await lstat(target)).isSymbolicLink())
    throw new Error('Test snapshot must not be a link');
  const dependencies = resolve(target, 'node_modules');
  if (existsSync(dependencies)) {
    if (!(await lstat(dependencies)).isSymbolicLink())
      throw new Error('Expected dependency junction in test snapshot');
    await unlink(dependencies);
  }
  await rm(target, { recursive: true, force: true });
}
await mkdir(target, { recursive: true });
for (const file of [
  'src',
  'public',
  'package.json',
  'tsconfig.json',
  'next.config.ts',
  'postcss.config.mjs',
]) {
  if (existsSync(resolve(root, file)))
    await cp(resolve(root, file), resolve(target, file), {
      recursive: true,
      force: true,
    });
}
if (!existsSync(resolve(target, 'node_modules')))
  await symlink(
    resolve(root, 'node_modules'),
    resolve(target, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir'
  );
const cli = resolve(root, 'node_modules/next/dist/bin/next');
const env = {
  ...process.env,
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
const build = spawn(process.execPath, [cli, 'build', target, '--webpack'], {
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
  [cli, 'start', target, '-p', '3102', '-H', '127.0.0.1'],
  { env, stdio: 'inherit', windowsHide: true }
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    server.kill();
  });
server.on('exit', (code) => process.exit(code ?? 0));
