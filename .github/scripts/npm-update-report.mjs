// Writes the Markdown body of the weekly npm update PR to stdout.
// Usage: node npm-update-report.mjs <package-lock.json before npm update>
// Run from the repository root after `npm update`.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const readJson = path => JSON.parse(readFileSync(path, 'utf8'));

const before = readJson(process.argv[2]).packages;
const after = readJson('package-lock.json').packages;
const pkg = readJson('package.json');
const direct = new Set([
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
]);

const updated = [];
let transitive = 0;
for (const key of new Set([ ...Object.keys(before), ...Object.keys(after) ])) {
  if (!key.startsWith('node_modules/')) {
    continue;
  }
  const from = before[key]?.version;
  const to = after[key]?.version;
  if (from === to) {
    continue;
  }
  const name = key.substring('node_modules/'.length);
  if (direct.has(name)) {
    updated.push([ name, from ?? '-', to ?? '-' ]);
  } else {
    transitive++;
  }
}
updated.sort((a, b) => a[0].localeCompare(b[0]));

// npm outdated exits with 1 when something is outdated
let outdatedJson;
try {
  outdatedJson = execFileSync('npm', [ 'outdated', '--json' ], { encoding: 'utf8' });
} catch (e) {
  outdatedJson = e.stdout;
}
const outdated = Object.entries(JSON.parse(outdatedJson || '{}'))
  // An entry is an array when a package is installed in several locations
  .map(([ name, info ]) => [ name, Array.isArray(info) ? info[0] : info ])
  .map(([ name, info ]) => [ name, info.current ?? '-', info.wanted, info.latest ])
  .sort((a, b) => a[0].localeCompare(b[0]));

// Colors for the changed part of a version, by the first part that differs (major, minor, rest)
const COLORS = [ 'red', 'orange', 'green' ];
const SAFE_VERSION = /^[0-9A-Za-z.+-]+$/;

/**
 * Formats `to` with the part that differs from `from` in color, like nala does for apt upgrades. GitHub Markdown has
 * no colors, but its math rendering (MathJax) does: $`\textsf{1.2.}\textsf{\color{green}{4}}`$. All versions use this
 * syntax so they have the same font.
 */
const highlight = (from, to) => {
  if (!SAFE_VERSION.test(to) || !SAFE_VERSION.test(from)) {
    return `\`${to}\``;
  }
  if (from === to) {
    return `$\`\\textsf{${to}}\`$`;
  }
  const fromParts = from.split('.');
  const toParts = to.split('.');
  let i = 0;
  while (i < toParts.length - 1 && fromParts[i] === toParts[i]) {
    i++;
  }
  const same = toParts.slice(0, i).map(part => `${part}.`).join('');
  const changed = toParts.slice(i).join('.');
  const color = COLORS[Math.min(i, COLORS.length - 1)];
  const prefix = same ? `\\textsf{${same}}` : '';
  return `$\`${prefix}\\textsf{\\color{${color}}{${changed}}}\`$`;
};

const table = (header, rows) => [
  `| ${header.join(' | ')} |`,
  `|${header.map(() => ' --- |').join('')}`,
  ...rows.map(row => `| ${row.join(' | ')} |`),
].join('\n');

const code = value => `\`${value}\``;
const version = value => highlight(value, value);

const lines = [ '`npm update`: updates within the version ranges in `package.json`.', '' ];
lines.push('## Updated');
lines.push('');
lines.push(updated.length > 0
  ? table([ 'Package', 'From', 'To' ], updated.map(([ name, from, to ]) => [ code(name), version(from), highlight(from, to) ]))
  : 'No direct dependencies updated.');
lines.push('');
lines.push(`Transitive dependencies changed: ${transitive}.`);
lines.push('');
lines.push('## Still outdated');
lines.push('');
if (outdated.length > 0) {
  lines.push('Not updated: the latest version is outside the range in `package.json` (new major, or a pinned version). Update these by hand.');
  lines.push('');
  lines.push(table([ 'Package', 'Current', 'Wanted', 'Latest' ], outdated.map(([ name, current, wanted, latest ]) =>
    [ code(name), version(current), highlight(current, wanted), highlight(current, latest) ])));
} else {
  lines.push('Nothing.');
}
console.log(lines.join('\n'));
