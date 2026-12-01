import { chromium, webkit, devices } from 'playwright';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';

const browserName = process.env.BROWSER ?? 'chromium';
const browserType = browserName === 'webkit' ? webkit : chromium;
const systemChromium = existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined;
const browser = await browserType.launch(browserName === 'chromium' ? { executablePath:systemChromium } : {});
const server = spawn(process.execPath, ['scripts/preview.mjs'], {
  env:{ ...process.env, PREVIEW_PREFIX:'/mandarin-studio/', PORT:'4319' }, stdio:['ignore','pipe','inherit'],
});
const base = 'http://localhost:4319/mandarin-studio/';
try {
  await once(server.stdout,'data');
  const context = await browser.newContext({ ...devices['iPhone 13'], defaultBrowserType:browserName });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.goto(base);
  await page.getByRole('heading', { name:'Mandarin Studio' }).waitFor();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  assert.equal(await page.locator('nav[aria-label=Primary] > a').count(),5);
  const manifest = await (await page.request.get(base + 'manifest.webmanifest')).json();
  assert.equal(manifest.display,'standalone');
  assert.equal((await page.request.get(base + manifest.icons[0].src)).status(),200);
  await page.getByRole('button',{ name:'HSK 1',exact:true }).click();
  await page.getByRole('button',{ name:'HSK 2',exact:true }).click();
  assert.equal(await page.locator('.level-filter [aria-pressed=true]').count(),2);

  await page.goto(base + '#/settings');
  const appearance = page.locator('select').filter({ has:page.locator('option[value=system]') });
  async function checkTheme(mode, scheme) {
    if (await appearance.inputValue() !== mode) await appearance.selectOption(mode);
    const result = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      function luminance(token) {
        const hex = style.getPropertyValue(token).trim().slice(1);
        const channels = hex.match(/../g).map(channel => parseInt(channel, 16) / 255)
          .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
      }
      const ratios = ['--text', '--muted', '--accent', '--danger'].flatMap(ink =>
        ['--bg', '--card', '--soft'].map(surface => {
          const values = [luminance(ink), luminance(surface)];
          return (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
        }));
      return { scheme:style.colorScheme, minimum:Math.min(...ratios) };
    });
    assert.equal(result.scheme, scheme);
    assert.ok(result.minimum >= 4.5, 'Theme text contrast must be at least 4.5:1');
  }
  await checkTheme('light', 'light');
  await checkTheme('dark', 'dark');
  await page.emulateMedia({ colorScheme:'dark' });
  await checkTheme('system', 'dark');
  await page.emulateMedia({ colorScheme:'light' });
  await checkTheme('system', 'light');

  const resource = name => page.locator('.resource-row').filter({ hasText:name });
  const installed = name => resource(name).getByText('Available offline');
  await resource('Chinese–English dictionary').getByRole('button',{ name:'Download',exact:true }).click();
  await installed('Chinese–English dictionary').waitFor({ timeout:25000 });
  await resource('HSK 1 learning pack').getByRole('button',{ name:'Download',exact:true }).click();
  await installed('HSK 1 learning pack').waitFor();
  const blocked = '**/hsk-2.*.json.gz';
  await page.route(blocked, route => route.fulfill({ status:200, body:'truncated' }));
  await resource('HSK 2 learning pack').getByRole('button',{ name:'Download',exact:true }).click();
  await page.getByText('The download is incomplete.').waitFor();
  await resource('HSK 2 learning pack').getByText('Available to download').waitFor();
  await page.unroute(blocked);
  let pending;
  await page.route(blocked, route => { pending = route; });
  await resource('HSK 2 learning pack').getByRole('button',{ name:'Download',exact:true }).click();
  await page.getByRole('button',{ name:'Cancel download' }).click();
  await page.getByText('Download cancelled.',{ exact:false }).waitFor();
  await pending?.abort().catch(() => {});
  await page.unroute(blocked);
  await resource('HSK 2 learning pack').getByRole('checkbox').check();
  await resource('HSK 3 learning pack').getByRole('checkbox').check();
  await page.getByRole('button',{ name:'Download selected' }).click();
  await installed('HSK 3 learning pack').waitFor();
  for (const level of ['4', '5', '6', '7–9']) {
    await resource('HSK ' + level + ' learning pack').getByRole('checkbox').check();
  }
  await page.getByRole('button',{ name:'Download selected' }).click();
  await installed('HSK 7–9 learning pack').waitFor();

  await page.goto(base + '#/lesson/tea-shop/reading');
  await page.locator('.reading-text').waitFor();
  await page.locator('.word-chip').filter({ hasText:'茶' }).getByText('chá',{ exact:true }).waitFor();
  await page.locator('.reading-text [data-word=茶]').first().click();
  await page.getByRole('dialog').getByRole('button',{ name:'Save word',exact:true }).first().click();
  await page.getByRole('button',{ name:'Close',exact:true }).click();
  await page.locator('.reading-text .lookup-text').evaluate(node => {
    const range = document.createRange();
    range.setStart(node.firstChild,0);
    range.setEnd(node.children[3],1);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await page.getByRole('button',{ name:'Look up selection' }).click();
  await page.getByText('Word-by-word breakdown').waitFor();
  await page.getByRole('button',{ name:'Close',exact:true }).click();

  const question = page.locator('.panel').filter({ hasText:'朋友想喝什么？' });
  await question.locator('[data-choice=茶]').click();
  await question.getByRole('button',{ name:'Check answer' }).click();
  await question.getByText('Needs another look').waitFor();
  await page.getByRole('button',{ name:'Mark reading complete' }).click();
  await page.goto(base + '#/lesson/tea-shop/blank');
  await page.getByLabel('Or type your answer').fill('喝');
  await page.getByRole('button',{ name:'Check answer' }).click();
  await page.getByText('Correct',{ exact:true }).waitFor();
  await page.goto(base + '#/lesson/tea-shop/match');
  const matches = ['It is hot today.', 'The friend wants to drink water.', 'Xiao An is inside the small shop.'];
  for (const [i,answer] of matches.entries()) {
    await page.getByRole('button',{ name:'Select sentence ' + (i + 1) }).click();
    await page.locator('.match-columns .answer').filter({ hasText:answer }).last().getByRole('button').click();
  }
  await page.getByRole('button',{ name:'Check answer' }).click();
  await page.getByText('Correct',{ exact:true }).waitFor();

  await context.setOffline(true);
  await page.goto(base + '#/learn/reading');
  const practice = page.locator('.practice-session');
  const bandPicker = page.locator('.practice-band select');
  await practice.getByText('Exercise 1 of 1000', { exact:true }).waitFor();
  assert.equal(await bandPicker.inputValue(), '1');
  assert.equal(await page.getByText('All topics', { exact:true }).count(), 0);
  const firstPrompt = await practice.locator('h3').textContent();
  await practice.getByRole('button',{ name:'Select answer A' }).click();
  await practice.getByRole('button',{ name:'Check answer' }).click();
  await practice.locator('.feedback strong').waitFor();
  await practice.getByRole('button',{ name:'Next', exact:true }).click();
  await practice.getByText('Exercise 2 of 1000', { exact:true }).waitFor();
  const nextPrompt = await practice.locator('h3').textContent();
  assert.notEqual(firstPrompt, nextPrompt);
  await page.reload();
  await practice.getByText('Exercise 2 of 1000', { exact:true }).waitFor();
  assert.equal(await practice.locator('h3').textContent(), nextPrompt);
  const grid = page.getByRole('group', { name:'Exercise numbers', exact:true });
  const ranges = page.locator('select').filter({ has:page.locator('option[value="49"]') });
  assert.equal(await grid.getByRole('button').count(), 20);
  await grid.getByRole('button', { name:'Exercise 20', exact:true }).click();
  await practice.getByText('Exercise 20 of 1000', { exact:true }).waitFor();
  await practice.getByRole('button', { name:'Next', exact:true }).click();
  await practice.getByText('Exercise 21 of 1000', { exact:true }).waitFor();
  assert.equal(await ranges.inputValue(), '1');
  await practice.getByRole('button', { name:'Exercise numbers', exact:true }).click();
  await ranges.selectOption('49');
  await grid.getByRole('button', { name:'Exercise 997', exact:true }).click();
  await practice.getByText('Exercise 997 of 1000', { exact:true }).waitFor();
  assert.equal(await grid.getByRole('button', { name:'Exercise 997', exact:true }).getAttribute('aria-current'), 'true');
  await page.reload();
  await practice.getByText('Exercise 997 of 1000', { exact:true }).waitFor();
  await bandPicker.selectOption('2');
  await practice.getByText('Exercise 1 of 1000', { exact:true }).waitFor();
  assert.equal(await bandPicker.inputValue(), '2');
  for (const mode of ['reading','blank','match','vocabulary']) {
    for (const level of ['1','2','3','4','5','6','7-9']) {
      await page.goto(base + '#/learn/' + mode + '/' + level + '/1000');
      await practice.getByText('Exercise 1000 of 1000', { exact:true }).waitFor();
      assert.equal(await bandPicker.inputValue(), level);
      assert.equal(await grid.getByRole('button', { name:'Exercise 1000', exact:true }).getAttribute('aria-current'), 'true');
      await practice.getByRole('button',{ name:'Next', exact:true }).click();
      await practice.getByText('Exercise 1 of 1000', { exact:true }).waitFor();
    }
  }
  await page.goto(base + '#/lesson/tea-shop/reading');
  await page.reload();
  await page.locator('.reading-text').waitFor();
  await page.getByRole('button',{ name:'Reading completed ✓' }).waitFor();
  await page.locator('.reading-text [data-word=茶]').first().click();
  await page.getByRole('button',{ name:'Saved ✓' }).first().waitFor();
  await page.getByRole('button',{ name:'Close',exact:true }).click();
  await page.goto(base + '#/personal');
  await page.getByLabel('Title',{ exact:true }).fill('测试');
  await page.getByLabel('Chinese text',{ exact:true }).fill('我想喝茶。<script>alert(1)</script>');
  await page.getByRole('button',{ name:'Save passage' }).click();
  assert.match(await page.locator('.personal-text').innerText(), /<script>/);
  assert.equal(await page.locator('.personal-text script').count(),0);

  await page.goto(base + '#/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button',{ name:'Export backup' }).click();
  const file = await (await download).path();
  assert.ok(file);
  await page.getByRole('button',{ name:'Remove all optional content' }).click();
  await page.getByRole('dialog').getByRole('button',{ name:'Remove resources' }).click();
  await resource('Chinese–English dictionary').getByText('Available to download').waitFor();
  await page.getByLabel('Choose backup file').setInputFiles(file);
  await page.getByRole('button',{ name:'Merge backup' }).click();
  await page.getByText('Backup restored.').waitFor();
  await page.goto(base + '#/mistakes');
  await page.getByText('Previous answer:').first().waitFor();
  await page.goto(base + '#/saved');
  await page.getByRole('button',{ name:'Definition' }).first().click();
  await page.getByRole('dialog').getByText('Saved definitions are still available.',{ exact:false }).waitFor();

  await context.setOffline(false);
  await page.goto(base + '#/settings');
  await resource('HSK 1 learning pack').getByRole('button',{ name:'Download',exact:true }).click();
  await installed('HSK 1 learning pack').waitFor();
  await page.goto(base + '#/lesson/tea-shop/reading');
  await page.getByRole('button',{ name:'Reading completed ✓' }).waitFor();

  const desktop = await browser.newContext({ viewport:{ width:1440,height:900 } });
  const wide = await desktop.newPage();
  const rootServer = spawn(process.execPath, ['scripts/preview.mjs'], {
    env:{ ...process.env, PREVIEW_PREFIX:'/', PORT:'4320' }, stdio:['ignore','pipe','inherit'],
  });
  try {
    await once(rootServer.stdout,'data');
    await wide.goto('http://localhost:4320/');
    await wide.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await desktop.setOffline(true);
    await wide.reload();
    await wide.getByRole('heading',{ name:'Mandarin Studio' }).waitFor();
    if (process.env.SMOKE_SCREENSHOT) await wide.screenshot({ path:process.env.SMOKE_SCREENSHOT });
  } finally {
    rootServer.kill();
  }
  await wide.getByRole('heading',{ name:'Mandarin Studio' }).waitFor();
  assert.equal(await wide.evaluate(() => document.body.scrollWidth <= innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log(browserName + ': mobile PWA offline/reinstall workflow and desktop layout passed.');
} finally {
  server.kill();
  await browser.close();
}
