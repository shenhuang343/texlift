import { chromium, firefox, webkit } from 'playwright-core';
import { readFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { inspectDocx } from '../src/index.js';
import { readDocx, decodeText } from '../src/archive.js';

const engines = { chromium, firefox, webkit };
const app = resolve('dist/TeXLift.html');
const html = await readFile(app, 'utf8');
const captures = process.env.TEXLIFT_CAPTURE;
if (captures) await mkdir(captures, { recursive: true });

async function testBrowser(name) {
  const engine = engines[name];
  if (!engine) throw new Error(`Unsupported browser ${name}`);
  const executablePath = process.env['TEXLIFT_' + name.toUpperCase() + '_PATH'];
  const browser = await engine.launch({ executablePath });
  const context = await browser.newContext({
    locale: 'en-US',
    offline: true,
    acceptDownloads: true,
    viewport: { width: 1376, height: 910 },
  });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  page.on('dialog', (dialog) => dialog.accept());
  const find = (selector) => page.locator(selector);
  const click = (selector) => find(selector).click();
  const wait = async (count) => {
    await page.waitForFunction(
      (n) =>
        document.querySelector('#results').getAttribute('aria-busy') === 'false' &&
        document.querySelectorAll('#results .eq').length === n,
      count,
    );
    await page.evaluate(() => document.fonts.ready);
  };
  const download = async (expected, selector = '#download') => {
    const [file] = await Promise.all([page.waitForEvent('download'), click(selector)]);
    assert.equal(file.suggestedFilename(), expected);
    assert.equal(await file.failure(), null);
    return readFile(await file.path());
  };
  const capture = async (label) => {
    if (!captures) return;
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: resolve(captures, name + '-' + label + '.png'), fullPage: true });
  };
  const sample = async (id, count) => {
    await click('#examples');
    await click(`[data-example="${id}"]`);
    await wait(count);
  };

  try {
    // Managed browsers can disallow navigation to local paths. In that mode
    // load the exact standalone HTML as an isolated, offline document.
    if (process.env.TEXLIFT_USE_CONTENT?.split(',').includes(name)) await page.setContent(html);
    else await page.goto(pathToFileURL(app).href);
    await wait(4);
    assert.equal(await find('#results math').count(), 4);
    await capture('home');
    for (const width of [320, 375, 430, 768, 851, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        const selectors = ['.toolbar', '.bar', '.intro', 'header', 'footer'];
        return [root, ...document.querySelectorAll(selectors.join(','))]
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => el.className || el.tagName);
      });
      assert.deepEqual(overflow, [], 'horizontal overflow at ' + width);
      if (width === 375) await capture('mobile');
    }
    await page.setViewportSize({ width: 1376, height: 910 });
    const demo = await download('gaussian.docx');
    assert.equal(inspectDocx(demo).existing, 4);

    await click('#language');
    await page.waitForFunction(() => document.querySelector('#input').value.includes('高斯积分'));
    await wait(4);
    assert.equal(await find('html').getAttribute('lang'), 'zh-CN');
    await capture('chinese');
    await sample('worksheet', 16);
    assert.deepEqual(
      await download('worksheet.zh-CN.fixed.docx'),
      await readFile('examples/worksheet.zh-CN.fixed.docx'),
    );
    await capture('word-zh');
    await click('#language');
    await wait(16);
    assert.equal(await find('#docxName strong').textContent(), 'worksheet.docx');
    await sample('gaussian', 4);

    await click('#formula');
    await wait(1);
    await find('#input').fill('\\frac{1}{\\sqrt{2}}');
    await wait(1);
    const one = await download('equation.docx');
    assert.match(decodeText(readDocx(one).files['word/document.xml']), /<m:rad>/);
    await click('#markdown');
    await wait(4);
    await click('#dollar');
    await wait(2);
    await click('#dollar');
    await wait(4);

    await sample('broken', 2);
    assert.equal(await find('.problem').count(), 1);
    await click('#issues');
    assert.equal(await find('.eq').count(), 1);
    await click('[data-edit="1"]');
    await find('#tex').fill('\\sqrt{x^2+y^2}');
    await find('#live math').waitFor();
    await click('#save');
    await wait(2);
    assert.equal(await find('.edited').count(), 1);
    await click('.eq [data-copy="1"]');
    await click('.copy-tabs [data-copy="mathml"]');
    assert.match(await find('#copyText').inputValue(), /<msqrt>/);
    await click('.copy-tabs [data-copy="omml"]');
    assert.match(await find('#copyText').inputValue(), /<m:rad>/);
    await page.keyboard.press('Escape');
    await click('input[data-select="2"]');
    const edited = await download('broken.docx');
    const editedResult = inspectDocx(edited);
    assert.equal(editedResult.existing, 1);
    assert.equal(editedResult.equations[0].latex, 'a^2+b^2=c^2');
    await sample('matrices', 4);
    assert.equal(await find('#results mtable').count(), 4);

    await find('#file').setInputFiles('examples/worksheet.docx');
    await wait(16);
    assert.equal(await find('.occurrence').count(), 16);
    await capture('word');
    const positions = await page.evaluate(() => {
      const source = [...document.querySelectorAll('.occurrence')];
      return [...document.querySelectorAll('.eq')].map((el, i) =>
        Math.abs(el.getBoundingClientRect().top - source[i].getBoundingClientRect().top),
      );
    });
    assert.ok(
      positions.every((p) => p < 2),
      'source rows must align with previews',
    );
    await click('#all');
    assert.equal(await find('#download').isDisabled(), true);
    await click('#all');
    assert.deepEqual(
      await download('worksheet.docx', '#original'),
      await readFile('examples/worksheet.docx'),
    );
    const fixed = await download('worksheet.fixed.docx');
    assert.deepEqual(fixed, await readFile('examples/worksheet.fixed.docx'));
    await find('#file').setInputFiles('examples/worksheet.fixed.docx');
    await wait(0);
    assert.equal(await find('#download').isDisabled(), true);
    await click('#clear');
    await wait(0);
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', 'Duplicated visible math x2x^2x2');
      data.setData(
        'text/html',
        '<p>A web equation <span class="katex"><span class="katex-mathml"><math><semantics><mi>x</mi><annotation encoding="application/x-tex">x^2</annotation></semantics></math></span><span class="katex-html">x2</span></span> and a display</p><div class="katex-display"><math><semantics><annotation encoding="application/x-tex">a+b</annotation></semantics></math></div><img src="https://invalid.example/tracker">',
      );
      // Firefox ignores clipboardData in a synthetic ClipboardEvent constructor.
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      document.querySelector('#input').dispatchEvent(event);
    });
    await wait(2);
    assert.equal(
      await find('#input').inputValue(),
      'A web equation \\(x^2\\) and a display\n\n\\[a+b\\]',
    );
    await find('#input').fill('Try $a$ and $b$.\n'.repeat(24));
    await wait(36);
    await click('#more');
    await wait(48);
    await find('#input').fill('<img src="https://invalid.example/pixel"> and $x^2$');
    await wait(1);
    assert.equal(await find('#highlight img').count(), 0);
    await find('#file').setInputFiles({
      name: 'not-a-document.docx',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('invalid'),
    });
    await find('#error').waitFor();
    await wait(1);
    const restored = await download('notes.docx');
    assert.equal(inspectDocx(restored).existing, 1);
    await click('#guide');
    assert.equal(await find('#helpDialog').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    console.log(
      `${name} ${browser.version()} · offline preview, review, editing, file I/O and exports passed`,
    );
  } catch (error) {
    console.error('Page errors', errors);
    console.error(
      'Status',
      await find('#error')
        .textContent()
        .catch(() => 'unavailable'),
    );
    await capture('failure');
    throw error;
  } finally {
    await browser.close();
  }
}

for (const name of (process.env.TEXLIFT_BROWSERS || 'chromium').split(',')) await testBrowser(name);
