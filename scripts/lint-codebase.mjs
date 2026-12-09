import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = process.cwd();
const errors = [];

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (['node_modules', '.next', 'test-results', 'playwright-report', '.git'].includes(entry.name)) {
      continue;
    }
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full)));
    } else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
if (pkg.name === 'react-example' || pkg.version === '0.0.0') {
  errors.push('package.json: must define production package name ("marpilot") and semantic version (not 0.0.0).');
}

const files = [
  ...(await walk(join(root, 'src'))),
  ...(await walk(join(root, 'tests'))),
  ...(await walk(join(root, 'scripts'))),
];

const secretPatterns = [
  /AIzaSy[A-Za-z0-9_-]{33}/,
  /sk-proj-[A-Za-z0-9_-]{20,}/,
  /sk-ant-[A-Za-z0-9_-]{20,}/,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
];

for (const file of files) {
  const rel = relative(root, file).replace(/\\/g, '/');
  if (rel === 'scripts/lint-codebase.mjs') continue;
  const content = await readFile(file, 'utf8');
  const isSrc = rel.startsWith('src/');
  const isClient = /^\s*['"]use client['"]/.test(content);

  if (/\bdebugger\b/.test(content)) {
    errors.push(`${rel}: forbidden debugger statement.`);
  }
  if (/\beval\s*\(|new\s+Function\s*\(/.test(content)) {
    errors.push(`${rel}: forbidden dynamic code execution (eval / new Function).`);
  }
  if (/@ts-ignore\b/.test(content)) {
    errors.push(`${rel}: forbidden @ts-ignore directive.`);
  }
  for (const pattern of secretPatterns) {
    if (pattern.test(content)) {
      errors.push(`${rel}: potential hardcoded credential matched ${pattern}.`);
    }
  }
  if (isSrc && /\bconsole\.log\s*\(/.test(content)) {
    errors.push(`${rel}: use structured logger instead of console.log in src/.`);
  }
  if (
    isSrc &&
    rel !== 'src/app/layout.tsx' &&
    /dangerouslySetInnerHTML/.test(content)
  ) {
    errors.push(`${rel}: forbidden dangerouslySetInnerHTML outside layout JSON-LD.`);
  }
  if (
    isClient &&
    /from\s+['"](?:@\/server\/|@\/lib\/server\/|\.\.?\/.*server\/|node:)/.test(content)
  ) {
    errors.push(`${rel}: client component must not import server-only or node: modules.`);
  }
}

if (errors.length > 0) {
  console.error('Static quality & security lint failed:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.info(`Static lint passed across ${files.length} files.`);
