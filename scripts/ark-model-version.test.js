const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, 'start.js'), 'utf8');
function start(overrides = {}) {
  const spawned = [];
  const env = { NODE_ENV: 'production', AUTH_MODE: 'required', MARKETCLAW_LLM_PROVIDER: 'volcengine-ark', MARKETCLAW_LLM_MODEL: 'doubao-seed-2-0-lite-260428', MARKETCLAW_REASONING_ARCHITECTURE: 'v3', MARKETCLAW_V3_CANDIDATE_VALIDATED: 'true', ...overrides };
  let exitCode;
  const stopped = {};
  try {
    vm.runInNewContext(source, {
      require: id => id === 'child_process' ? { spawn: (...args) => { spawned.push(args); return { on() {} }; } } : require(id),
      __dirname, console: { error() {} },
      process: { env, argv: ['node', 'start.js'], execPath: process.execPath, exit: code => { exitCode = code; throw stopped; } }
    });
  } catch (error) { if (error !== stopped) throw error; }
  return { spawned, exitCode };
}
test('approved Ark 260428 starts with authentication enforced', () => {
  const result = start();
  assert.equal(result.exitCode, undefined);
  assert.equal(result.spawned.length, 1);
  assert.equal(result.spawned[0][2].env.AUTH_MODE, 'required');
});
test('retired or unapproved models and disabled safety flags cannot start production', () => {
  for (const invalid of [{ MARKETCLAW_LLM_MODEL: 'doubao-seed-2-0-lite-260215' }, { MARKETCLAW_LLM_MODEL: 'unreviewed-model' }, { MARKETCLAW_LLM_PROVIDER: 'other-provider' }, { MARKETCLAW_V3_CANDIDATE_VALIDATED: 'false' }, { AUTH_MODE: 'test' }, { AUTH_MODE: 'disabled' }]) {
    const result = start(invalid);
    assert.equal(result.exitCode, 78);
    assert.equal(result.spawned.length, 0);
  }
});
