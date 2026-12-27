import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { xml } from '../src/xml.js';
import { pack } from '../src/archive.js';
import { version } from '../src/version.js';

const read = (path) => readFile(path, 'utf8');
const base64 = async (path) => (await readFile(path)).toString('base64');
const digest = (data, encoding) => createHash('sha256').update(data).digest(encoding);
const pkg = JSON.parse(await read('package.json'));
if (pkg.version !== version) throw new Error('Package and CLI versions differ.');

const fonts = {
  DM: ['@fontsource-variable/dm-sans', 'dm-sans-latin-wght-normal.woff2'],
  NEWS: ['@fontsource-variable/newsreader', 'newsreader-latin-wght-italic.woff2'],
  STIX: ['@fontsource/stix-two-math', 'stix-two-math-math-400-normal.woff2'],
};

async function licenses(modules) {
  let result = 'TeXLift\n\n' + (await read('LICENSE'));
  for (const name of [...new Set(modules)].sort()) {
    const path = 'node_modules/' + name;
    const file = (await readdir(path)).find((f) => /^license/i.test(f));
    if (!file) throw new Error(`Missing license for ${name}`);
    const info = JSON.parse(await read(`${path}/package.json`));
    result += `\n\n---\n${name} ${info.version}\n\n${await read(`${path}/${file}`)}`;
  }
  return result;
}

async function bundle(file, options = {}) {
  const { outputFiles, metafile } = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    metafile: true,
    legalComments: 'none',
    minify: true,
    target: 'es2022',
    platform: 'browser',
    format: 'iife',
    ...options,
  });
  const modules = Object.keys(metafile.inputs).flatMap((path) => {
    const match = /^node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(path);
    return match ? [match[1]] : [];
  });
  return { code: outputFiles[0].text, modules };
}

await mkdir('dist', { recursive: true });
const worker = await bundle('web/worker.js');
const samples = {
  worksheet: [
    await base64('examples/worksheet.docx'),
    await base64('examples/worksheet.zh-CN.docx'),
  ],
};
for (const name of ['gaussian', 'matrices']) {
  samples[name] = [await read(`examples/${name}.md`), await read(`examples/${name}.zh-CN.md`)];
}
const app = await bundle('web/app.js', {
  define: {
    WORKER_SOURCE: JSON.stringify(worker.code),
    EXAMPLES: JSON.stringify(samples),
  },
});
const cli = await bundle('src/cli.js', { platform: 'node', target: 'node20', format: 'esm' });
const notices = await licenses([
  ...worker.modules,
  ...app.modules,
  ...Object.values(fonts).map(([name]) => name),
]);
const cliNotices = await licenses(cli.modules);
const cliText = cli.code + '\n/*\n' + cliNotices.replaceAll('*/', '* /') + '\n*/\n';
const code = app.code.replace(/<\/script/gi, '<\\/script');
let css = await read('web/style.css');
for (const [key, [name, file]] of Object.entries(fonts)) {
  css = css.replace(`__${key}__`, await base64(`node_modules/${name}/files/${file}`));
}
const html = (await read('web/index.html'))
  .replaceAll('__ICON__', await base64('web/icon.svg'))
  .replaceAll('__VERSION__', version)
  .replace('__HASH__', digest(code, 'base64'))
  .replace('__NOTICES__', () => xml(notices))
  .replace('/* STYLE */', () => css)
  .replace('/* APP */', () => code);

const files = { 'TeXLift.html': html, 'texlift.mjs': cliText };
let manifest = '';
for (const [name, data] of Object.entries(files)) {
  await writeFile('dist/' + name, data, { mode: name.endsWith('mjs') ? 0o755 : 0o644 });
  manifest += digest(data, 'hex') + '  ' + name + '\n';
  console.log(`${name} · ${Math.round(Buffer.byteLength(data) / 1024)} KiB`);
}
await writeFile('dist/SHA256SUMS', manifest);
const archive = pack({
  ...files,
  SHA256SUMS: manifest,
  LICENSE: await read('LICENSE'),
  'README.txt': await read('scripts/offline.txt'),
});
const archiveName = `TeXLift-${version}.zip`;
await writeFile('dist/' + archiveName, archive);
console.log(
  `${archiveName} · ${Math.round(archive.length / 1024)} KiB · SHA-256 ${digest(archive, 'hex')}`,
);
