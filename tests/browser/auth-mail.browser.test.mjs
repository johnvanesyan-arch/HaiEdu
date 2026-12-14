import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {authMailReview} from '../../scripts/render-auth-mail.mjs';

test('Armenian Auth mail drafts fit narrow and desktop readers at normal and double text size', async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  await page.route('**/*', route => { requests.push(route.request().resourceType()); return route.abort(); });
  for (const [kind, {html}] of Object.entries(authMailReview().templates)) {
    // Fictional URL only. No browser navigation, provider request or mail delivery.
    const target = 'https://example.invalid/action?key=synthetic&view=demo';
    await page.setContent('<!doctype html><meta charset="utf-8">' + html.replace('{{ .ConfirmationURL }}', target.replaceAll('&', '&amp;')));
    const links = await page.locator('a').evaluateAll(nodes => nodes.map(node => node.href));
    assert.deepEqual(links, kind.endsWith('_notification') ? [] : [target], kind);
    for (const width of [320, 1280]) {
      await page.setViewportSize({width, height: 800});
      for (const scale of [1, 2]) {
        const fits = await page.evaluate(scale => {
          document.body.style.fontSize = (16 * scale) + 'px';
          return document.documentElement.scrollWidth <= innerWidth &&
            Array.from(document.querySelectorAll('h1,p,a')).every(node =>
              node.textContent.trim().length && node.getBoundingClientRect().height > 0);
        }, scale);
        assert.ok(fits, kind + ' at ' + width + ' × ' + scale);
      }
    }
  }
  assert.deepEqual(requests, []);
});
