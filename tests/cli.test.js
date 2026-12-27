import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { inspectDocx } from '../src/index.js';

const cli = resolve('src/cli.js');
function fixture(t) {
  mkdirSync('.artifacts', { recursive: true });
  const cwd = mkdtempSync(resolve('.artifacts/cli-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const file = (name) => join(cwd, name);
  const run = (args, input = '') =>
    spawnSync(process.execPath, [cli, ...args], { cwd, input, encoding: 'utf8' });
  writeFileSync(file('one.md'), 'A $x^2$ and $b$.');
  writeFileSync(file('two.md'), 'Some $\\notafunction{x}$ and $c$.');
  return { run, file };
}

test('default command creates a new file and refuses a second write', (t) => {
  const { run, file } = fixture(t);
  assert.equal(run(['one.md']).status, 0);
  const saved = readFileSync(file('one.docx'));
  assert.equal(inspectDocx(saved).existing, 2);
  const again = run(['one.md']);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /already exists/);
  assert.deepEqual(readFileSync(file('one.docx')), saved);
  assert.equal(run(['one.docx', '-o', 'one.docx']).status, 1);
  assert.deepEqual(readFileSync(file('one.docx')), saved);
});

test('check with JSON returns a review plan and writes no files', (t) => {
  const { run, file } = fixture(t);
  const dry = run(['--check', '--json', 'one.md', 'two.md']);
  assert.equal(dry.status, 0);
  const [good, bad] = JSON.parse(dry.stdout);
  assert.equal(good.ready, 2);
  assert.equal(bad.failed, 1);
  assert.equal(bad.output, null);
  assert.equal(existsSync(file('one.docx')), false);
  assert.equal(existsSync(file('two.docx')), false);
});

test('strict batches retain successful outputs and exit 2 on conversion issues', (t) => {
  const { run, file } = fixture(t);
  const result = run(['--strict', 'one.md', 'two.md', '--out-dir', 'out']);
  assert.equal(result.status, 2);
  assert.equal(existsSync(file('out/one.docx')), true);
  assert.equal(existsSync(file('out/two.docx')), false);
});

test('a failed input does not stop the remaining batch', (t) => {
  const { run, file } = fixture(t);
  const out = run(['missing.docx', 'one.md', '--json']);
  assert.equal(out.status, 1);
  assert.match(JSON.parse(out.stdout)[0].error, /ENOENT/);
  assert.equal(inspectDocx(readFileSync(file('one.docx'))).existing, 2);
});

test('stdin, formula mode and per-equation skipping', (t) => {
  const { run, file } = fixture(t);
  assert.equal(run(['-', '--formula', '-o', 'my.docx'], '\\sqrt{3}').status, 0);
  assert.equal(inspectDocx(readFileSync(file('my.docx'))).existing, 1);
  assert.equal(run(['one.md', '--skip', '2']).status, 0);
  const fixed = inspectDocx(readFileSync(file('one.docx')));
  assert.equal(fixed.existing, 1);
  assert.equal(fixed.equations[0].latex, 'b');
  assert.equal(run(['one.docx']).status, 0);
  assert.equal(inspectDocx(readFileSync(file('one.fixed.docx'))).existing, 2);
});

test('invalid flags, conflicts and bad selections fail without writing', (t) => {
  const { run, file } = fixture(t);
  for (const args of [
    ['--never'],
    ['--skip', '9', 'one.md'],
    ['--skip', '0', 'one.md'],
    ['--skip', 'a', 'one.md'],
    ['one.md', '-o', 'sample.txt'],
    ['one.md', 'two.md', '-o', 'output.docx'],
    ['-', '-'],
    ['one.md', 'one.md'],
    ['--out-dir', 'out', 'one.md', '-o', 'out/test.docx'],
  ])
    assert.equal(run(args).status, 1, args.join(' '));
  assert.equal(existsSync(file('one.docx')), false);
});
