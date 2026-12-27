import { readFile, writeFile } from 'node:fs/promises';
import { inspectMarkdown, inspectDocx } from '../src/index.js';
import assert from 'node:assert/strict';

const input = await readFile('examples/worksheet.md', 'utf8');
const plan = inspectMarkdown(input);
assert.ok(plan.equations.every((e) => !e.error));
const before = plan.render({ skip: plan.equations.map((e) => e.id) });
const repair = inspectDocx(before);
assert.equal(repair.equations.length, plan.equations.length);
const after = repair.render();
assert.equal(inspectDocx(after).existing, plan.equations.length);
await writeFile('examples/worksheet.docx', before);
await writeFile('examples/worksheet.fixed.docx', after);
console.log(`Wrote a before/after pair with ${plan.equations.length} equations.`);
