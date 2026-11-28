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

let routeSource;
try {
  routeSource = fs.readFileSync(routesFile, 'utf8');
} catch (error) {
  console.error(`Unable to read routes file ${routesFile}: ${error.message}`);
  process.exit(2);
}
const routes = [];
function stringArguments(source) {
  const chunks = [];
  let chunk = '';
  let quote = null;
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quote) {
      chunk += char;
      if (char === '\\') chunk += source[++i] ?? '';
      else if (char === quote) quote = null;
    } else if (char === '"' || char === "'" || char === '`') { quote = char; chunk += char; }
    else if (char === '(' || char === '[' || char === '{') { depth++; chunk += char; }
    else if (char === ')' || char === ']' || char === '}') { depth--; chunk += char; }
    else if (char === ',' && depth === 0) { chunks.push(chunk); chunk = ''; }
    else chunk += char;
  }
  chunks.push(chunk);
  return chunks.map((part) => part.trim().match(/^(['"])(.*?)\1$/s)?.[2] ?? null);
}
function calls(source, name) {
  const found = [];
  const startPattern = new RegExp(`\\b${name}\\s*\\(`, 'g');
  for (const match of source.matchAll(startPattern)) {
    const start = match.index + match[0].length;
    let depth = 1, quote = null, escaped = false;
    for (let i = start; i < source.length; i++) {
      const char = source[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === quote) quote = null;
      } else if (char === '"' || char === "'" || char === '`') quote = char;
      else if (char === '(') depth++;
      else if (char === ')' && --depth === 0) { found.push({ index: match.index, end: i, args: source.slice(start, i) }); break; }
    }
  }
  return found;
}
const routeCalls = calls(routeSource, 'route');
for (const call of routeCalls) {
  const args = stringArguments(call.args);
  if (args.length < 2 || args[0] == null || args[1] == null) {
    console.error(`Unable to parse route() call at app/routes.ts:${routeSource.slice(0, call.index).split('\n').length}`);
    process.exit(2);
  }
  const parents = routeCalls.filter((parent) => parent.index < call.index && parent.end > call.index)
    .map((parent) => stringArguments(parent.args)[0]).filter(Boolean);
  const routePath = [...parents, args[0]].filter(Boolean).join('/');
  routes.push({ path: `/${routePath}`.replace(/\/$/, '') || '/', file: args[1] });
}
for (const match of routeSource.matchAll(/\bindex\s*\(\s*(['"])(.*?)\1\s*\)/gs)) {
  routes.push({ path: '/', file: match[2] });
}

const missing = routes.filter(({ file }) => !fs.existsSync(path.resolve(path.dirname(routesFile), file)));
const byPath = new Map();
for (const route of routes) byPath.set(route.path, [...(byPath.get(route.path) ?? []), route]);
const duplicates = [...byPath].filter(([, entries]) => entries.length > 1).map(([routePath, entries]) => ({ path: routePath, files: entries.map((entry) => entry.file) }));

const links = [];
const patterns = [
  /<(?:Link|NavLink|a)\b/g,
  /\b(?:navigate|redirect)\s*\(\s*(['"])([^'"\n]*)\1/g,
  /\b(?:navigate|redirect)\s*\(\s*`([^`\n]*)`/g,
  /\blink\s*:\s*(['"])([^'"\n]*)\1/g,
  /\blink\s*:\s*`([^`\n]*)`/g,
];
const sourceFiles = option('--source', null) ? walk(sourceDir) : walk(root);
for (const file of sourceFiles) {
  const source = fs.readFileSync(file, 'utf8');
  for (const regex of patterns) {
    regex.lastIndex = 0;
    for (const match of source.matchAll(regex)) {
      const candidates = [];
      if (regex === patterns[0]) {
        let end = match.index + match[0].length, braces = 0, quote = null, escaped = false;
        for (; end < source.length; end++) {
          const char = source[end];
          if (quote) {
            if (escaped) escaped = false;
            else if (char === '\\') escaped = true;
            else if (char === quote) quote = null;
          } else if (char === '"' || char === "'" || char === '`') quote = char;
          else if (char === '{') braces++;
          else if (char === '}') braces--;
          else if (char === '>' && braces === 0) break;
        }
        const tag = source.slice(match.index, end + 1);
        for (const attr of tag.matchAll(/\b(?:to|href)\s*=\s*(?:\{\s*)?(['"])(.*?)\1\s*\}?/gs)) candidates.push({ value: attr[2], offset: attr.index });
        for (const attr of tag.matchAll(/\b(?:to|href)\s*=\s*\{\s*`([^`\n]*)`\s*\}/g)) candidates.push({ value: attr[1], offset: attr.index });
      } else candidates.push({ value: match[2] ?? match[1], offset: 0 });
      for (const { value } of candidates) {
        if (!value.startsWith('/') || value.startsWith('//')) continue;
        const pathname = value.replace(/\$\{[^}]+\}/g, 'dynamic-segment').split(/[?#]/, 1)[0].replace(/\/$/, '') || '/';
        links.push({ file: path.relative(root, file), line: source.slice(0, match.index).split('\n').length, path: pathname });
      }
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
