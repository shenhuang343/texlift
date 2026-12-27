#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { extname, basename, dirname, join, resolve } from 'node:path';
import { mkdir, open, readFile, stat } from 'node:fs/promises';
import { inspectDocx, inspectMarkdown } from './index.js';
import { decodeText, MAX_DOCX, MAX_TEXT } from './archive.js';
import { version } from './version.js';

const help = `TeXLift ${version} · Editable Word equations, offline

Usage
  texlift draft.docx
  texlift notes.md -o notes.docx
  texlift --check --json chapter.docx
  texlift --out-dir converted chapter1.docx chapter2.docx
  texlift --formula - -o equation.docx

Accepts .docx, UTF-8 .md, .markdown, .txt, or - for standard input.
Output defaults to <stem>.fixed.docx for Word files and <stem>.docx for text.
Existing files are never overwritten.

Options
  -o, --output PATH   Output .docx path for one input
  -d, --out-dir DIR   Write all results to this directory
      --check         Inspect only, without writing a document
      --strict        Skip writing any file with unconvertible equations (exit 2)
      --json          Print an array of reports, including equation sources
      --no-dollar     Ignore single-dollar math. Still recognizes $$, \\(, \\[
      --formula       Treat text as one equation, delimiters optional
      --skip 2,5      Leave selected one-based equation IDs unchanged
  -h, --help          Show this help
  -v, --version       Show the version`;

const options = {
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
  output: { type: 'string', short: 'o' },
  'out-dir': { type: 'string', short: 'd' },
  check: { type: 'boolean' },
  strict: { type: 'boolean' },
  json: { type: 'boolean' },
  'no-dollar': { type: 'boolean' },
  formula: { type: 'boolean' },
  skip: { type: 'string' },
};

async function readStdin() {
  const buffers = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > MAX_TEXT) throw new Error('Standard input exceeds 2 MiB.');
    buffers.push(chunk);
  }
  return Buffer.concat(buffers);
}

function targets(files, flags) {
  if (flags.output && (files.length > 1 || flags['out-dir']))
    throw new Error('Use -o with one input and no --out-dir.');
  if (flags.output && !/\.docx$/i.test(flags.output)) throw new Error('Output must end in .docx.');
  if (files.filter((path) => path === '-').length > 1)
    throw new Error('Read standard input only once.');
  if (flags.skip && !/^[1-9]\d*(,[1-9]\d*)*$/.test(flags.skip))
    throw new Error('Expected --skip 1,2,3.');
  if (flags.skip && files.length > 1) throw new Error('--skip takes a single input.');
  const seen = new Set(files.map((f) => resolve(f)));
  return files.map((path) => {
    const ext = extname(path);
    const word = ext.toLowerCase() === '.docx';
    if (!word && path !== '-' && !/\.(md|markdown|txt)$/i.test(path) && !flags.formula) {
      throw new Error(`Unsupported input ${path}. Choose a .docx, .md, .markdown or .txt file.`);
    }
    if (word && flags.formula) throw new Error('--formula accepts text only.');
    const stem = path === '-' ? 'stdin' : basename(path, ext);
    const filename = stem + (word ? '.fixed.docx' : '.docx');
    const output = flags.output || join(flags['out-dir'] || dirname(path), filename);
    if (!flags.check && seen.has(resolve(output)))
      throw new Error(`Conflicting path ${output}. Choose a different destination.`);
    seen.add(resolve(output));
    return { path, word, output };
  });
}

async function convert({ path, word, output }, flags) {
  if (path !== '-') {
    const info = await stat(path);
    if (!info.isFile()) throw new Error('Expected a regular file.');
    if (info.size > (word ? MAX_DOCX : MAX_TEXT)) throw new Error('Input exceeds the size limit.');
  }
  const bytes = path === '-' ? await readStdin() : await readFile(path);
  const settings = { singleDollar: !flags['no-dollar'], formula: flags.formula };
  const plan = word ? inspectDocx(bytes, settings) : inspectMarkdown(decodeText(bytes), settings);
  const skip = new Set(flags.skip?.split(',').map(Number));
  if ([...skip].some((id) => id > plan.equations.length))
    throw new Error('Unknown equation ID in --skip.');
  const equations = plan.equations.map(({ id, latex, display, part, paragraph, line, error }) => ({
    id,
    latex,
    display,
    part,
    paragraph,
    line,
    error,
    status: skip.has(id) ? 'skipped' : error ? 'unsupported' : 'ready',
  }));
  const ready = equations.filter((item) => item.status === 'ready').length;
  const failed = equations.filter((item) => item.status === 'unsupported').length;
  const blocked = Boolean(flags.strict && failed);
  const report = {
    input: path,
    output: null,
    existing: plan.existing,
    ready,
    failed,
    skipped: skip.size,
    blocked,
    equations,
  };
  if (!flags.check && !blocked) {
    const result = plan.render({ skip });
    if (flags['out-dir']) await mkdir(flags['out-dir'], { recursive: true });
    // Exclusive creation protects both original files and earlier conversions.
    const file = await open(output, 'wx', 0o600);
    try {
      await file.writeFile(result);
    } finally {
      await file.close();
    }
    report.output = output;
  }
  return report;
}

function print(report, check) {
  if (report.error) {
    console.error(`${report.input} — ${report.error}`);
    return;
  }
  const action = report.output
    ? ` → ${report.output}`
    : report.blocked
      ? ' (strict mode, no output)'
      : '';
  console.log(
    `${report.input}${action}  ${report.ready} ${report.output ? 'converted' : 'ready'}, ${report.failed} unsupported, ${report.skipped} skipped, ${report.existing} already native`,
  );
  for (const item of report.equations) {
    if (!check && item.status !== 'unsupported') continue;
    const where = item.line ? `line ${item.line}` : `${item.part} ¶${item.paragraph}`;
    const preview = item.latex.replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ').slice(0, 90);
    console.log(
      `  #${item.id} ${where} · ${item.status} · ${preview}${item.error ? ' — ' + item.error : ''}`,
    );
  }
}

async function main() {
  const { values: flags, positionals } = parseArgs({ options, allowPositionals: true });
  if (flags.version) return console.log(version);
  if (flags.help || !positionals.length) return console.log(help);
  const reports = [];
  for (const file of targets(positionals, flags)) {
    let report;
    try {
      report = await convert(file, flags);
    } catch (error) {
      report = {
        input: file.path,
        error:
          error.code === 'EEXIST'
            ? `${file.output} already exists. Choose a new filename.`
            : error.message,
      };
    }
    reports.push(report);
    if (!flags.json) print(report, flags.check);
  }
  if (flags.json) console.log(JSON.stringify(reports, null, 2));
  process.exitCode = reports.some((r) => r.error) ? 1 : reports.some((r) => r.blocked) ? 2 : 0;
}

main().catch((error) => {
  console.error(`texlift — ${error.message}`);
  process.exitCode = 1;
});
