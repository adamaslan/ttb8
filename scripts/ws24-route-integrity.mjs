#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2);
function option(name, fallback) {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args[i + 1];
}
const root = path.resolve(option('--root', process.cwd()));
const routesFile = path.resolve(root, option('--routes', 'app/routes.ts'));
const sourceDir = path.resolve(root, option('--source', 'app'));
const extensions = new Set(['.ts', '.tsx', '.js', '.jsx']);
const ignoredDirs = new Set(['.git', 'node_modules', 'tests', 'docs', 'file-archive', 'public', '.agents', '.claude', 'instagram-queue']);

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ignoredDirs.has(entry.name) ? [] : walk(full);
    return extensions.has(path.extname(entry.name)) ? [full] : [];
  });
}
function routeMatches(routePath, target) {
  const pattern = routePath.split('/').filter(Boolean);
  const parts = target.split('/').filter(Boolean);
  let i = 0;
  for (; i < pattern.length; i++) {
    if (pattern[i] === '*') return true;
    if (parts[i] === undefined || (!pattern[i].startsWith(':') && pattern[i] !== parts[i])) return false;
  }
  return i === parts.length;
}

const routeSource = fs.readFileSync(routesFile, 'utf8');
const routes = [];
for (const match of routeSource.matchAll(/\bindex\s*\(\s*(['"])(.*?)\1\s*\)|\broute\s*\(\s*(['"])(.*?)\3\s*,\s*(['"])(.*?)\5\s*\)/gs)) {
  const isIndex = match[2] !== undefined;
  const routePath = isIndex ? '' : match[4];
  const targetFile = isIndex ? match[2] : match[6];
  routes.push({ path: `/${routePath}`.replace(/\/$/, '') || '/', file: targetFile });
}

const missing = routes.filter(({ file }) => !fs.existsSync(path.resolve(path.dirname(routesFile), file)));
const byPath = new Map();
for (const route of routes) byPath.set(route.path, [...(byPath.get(route.path) ?? []), route]);
const duplicates = [...byPath].filter(([, entries]) => entries.length > 1).map(([routePath, entries]) => ({ path: routePath, files: entries.map((entry) => entry.file) }));

const links = [];
const patterns = [
  /<Link\b[^>]*?\bto\s*=\s*(['"])([^'"\n]*)\1/gs,
  /<Link\b[^>]*?\bto\s*=\s*\{?`([^`\n]*)`\}?/gs,
  /\bhref\s*=\s*(['"])([^'"\n]*)\1/gs,
  /\bhref\s*=\s*\{?`([^`\n]*)`\}?/gs,
  /\bnavigate\s*\(\s*(['"])([^'"\n]*)\1/gs,
  /\bnavigate\s*\(\s*`([^`\n]*)`/gs,
];
const sourceFiles = option('--source', null) ? walk(sourceDir) : walk(root);
for (const file of sourceFiles) {
  const source = fs.readFileSync(file, 'utf8');
  for (const regex of patterns) {
    regex.lastIndex = 0;
    for (const match of source.matchAll(regex)) {
      const value = match[2] ?? match[1];
      if (!value.startsWith('/') || value.startsWith('//')) continue;
      const pathname = value.replace(/\$\{[^}]+\}/g, 'dynamic-segment').split(/[?#]/, 1)[0].replace(/\/$/, '') || '/';
      links.push({ file: path.relative(root, file), line: source.slice(0, match.index).split('\n').length, path: pathname });
    }
  }
}
const unresolved = links.filter(({ path: target }) => !routes.some((route) => routeMatches(route.path, target)));
const report = { routes: routes.length, linksChecked: links.length, missing: missing.length, duplicates: duplicates.length, unresolved: unresolved.length };
console.log(`Route integrity: ${JSON.stringify(report)}`);
for (const item of missing) console.log(`MISSING_TARGET ${item.path} -> ${item.file}`);
for (const item of duplicates) console.log(`DUPLICATE_PATH ${item.path} -> ${item.files.join(', ')}`);
for (const item of unresolved) console.log(`UNRESOLVED_LINK ${item.file}:${item.line} -> ${item.path}`);
if (missing.length || duplicates.length || unresolved.length) process.exitCode = 1;
