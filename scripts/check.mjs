// Fast checks (about a second, no browser). Catches the mistakes that break the installed app without an obvious error.
//   node scripts/check.mjs             all checks; "did the version go up?" compares with origin's default branch
//   CHECK_BASE=<git ref> node ...      compare with another ref
//   node scripts/check.mjs --no-version   skip the version check (used while still editing)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const problems = [];
const read = f => readFileSync(f, 'utf8');
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

const html = read('index.html'), app = read('app.js'), sw = read('sw.js');

// 1. Every script parses.
for (const f of ['app.js', 'db.js', 'sms.js', 'sw.js']) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { problems.push(`${f} does not parse:\n${String(e.stderr).split('\n').slice(0, 5).join('\n')}`); }
}

// 2. The offline list in sw.js is complete, and everything on it exists.
const cached = [...(sw.match(/const FILES = \[([\s\S]*?)\]/)?.[1] || '').matchAll(/'([^']+)'/g)].map(m => m[1]);
if (!cached.length) problems.push('sw.js: could not read the FILES list');
for (const f of cached) if (f !== './' && !existsSync(f)) problems.push(`sw.js caches ${f}, which does not exist. Install fails and the app stops working offline.`);
const local = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map(m => m[1]).filter(u => !/^https?:/.test(u) && !u.endsWith('.svg'));
for (const f of local) if (!cached.includes(f)) problems.push(`index.html loads ${f}, but sw.js does not cache it, so it is missing offline.`);

// 3. Every $('id') in app.js has an element, in index.html or in markup that app.js builds.
const ids = new Set([...(html + app).matchAll(/\bid="([\w-]+)"/g)].map(m => m[1]));
for (const id of new Set([...app.matchAll(/\$\('([\w-]+)'\)/g)].map(m => m[1]))) if (!ids.has(id)) problems.push(`app.js uses $('${id}'), but no element has that id.`);
const seen = new Set();
for (const [, id] of html.matchAll(/\bid="([\w-]+)"/g)) { if (seen.has(id)) problems.push(`index.html has two elements with id "${id}".`); seen.add(id); }

// 4. App files changed => the version in sw.js went up. That is what triggers the "New version ready" notice.
const version = src => Number(src.match(/const CACHE = 'expenses-v(\d+)'/)?.[1]);
if (!version(sw)) problems.push("sw.js: CACHE must look like 'expenses-v26'");
else if (!process.argv.includes('--no-version')) {
  // Cloud clones have no origin/HEAD, so the default branch is also named here.
  const refs = process.env.CHECK_BASE ? [process.env.CHECK_BASE] : ['origin/HEAD', 'origin/claude/project-thread-guntfr'];
  let base = '';
  for (const ref of refs) { try { base = git('merge-base', ref, 'HEAD'); break; } catch {} }
  if (!base) console.log(`note: ${refs.join(' and ')} not found, version check skipped`);
  if (base) {
    const changed = git('diff', '--name-only', base, '--', 'index.html', 'app.js', 'db.js', 'sms.js', 'styles.css', 'sw.js', 'manifest.webmanifest', 'icons');
    const before = version(git('show', `${base}:sw.js`));
    if (changed && version(sw) <= before) problems.push(`App files changed (${changed.split('\n').join(', ')}) but sw.js is still at v${version(sw)}. Raise CACHE to 'expenses-v${before + 1}'.`);
  }
}

if (problems.length) { console.error(problems.map(p => '✗ ' + p).join('\n')); process.exit(1); }
console.log(`✓ checks passed (app version v${version(sw)})`);
