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
