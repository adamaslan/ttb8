import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.resolve(here, '../../scripts/ws24-route-integrity.mjs');
function run(fixture, extra = []) {
  const result = spawnSync(process.execPath, [script, '--root', path.join(here, fixture), ...extra], { encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}
const dynamic = run('dynamic');
assert.equal(dynamic.status, 0, `dynamic route templates should match parameterized and splat routes:\n${dynamic.output}`);
assert.match(dynamic.output, /"linksChecked":2/);
assert.match(dynamic.output, /"unresolved":0/);
const outside = run('outside');
assert.equal(outside.status, 1, `source outside app with a broken internal link should be scanned:\n${outside.output}`);
assert.match(outside.output, /UNRESOLVED_LINK server\/link\.tsx/);
const broken = run('broken');
assert.equal(broken.status, 1, `broken negative control must fail:
${broken.output}`);
assert.match(broken.output, /MISSING_TARGET \/same/);
assert.match(broken.output, /DUPLICATE_PATH \/same/);
assert.match(broken.output, /UNRESOLVED_LINK app\/home\.tsx/);
const clean = run('clean');
assert.equal(clean.status, 0, `clean fixture should pass:
${clean.output}`);
assert.match(clean.output, /"missing":0,"duplicates":0,"unresolved":0/);
const coverage = run('coverage');
assert.equal(coverage.status, 1, `all static internal link forms must be scanned:
${coverage.output}`);
for (const target of ['/nav-missing', '/brace-to-missing', '/brace-href-missing', '/redirect-missing', '/object-link-missing']) {
  assert.ok(coverage.output.includes(target), `expected unresolved ${target}:
${coverage.output}`);
}
const nested = run('nested');
assert.equal(nested.status, 0, `nested route declarations should parse without false positives:
${nested.output}`);
