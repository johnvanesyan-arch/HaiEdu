// Local audit of the built entry pages. Run npm run build:web first.
// No credentials, provider requests or persistent state. Role checks stop at the first destination.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';
import { serveWeb, installSignedOutClient } from './fixtures/built-web-server.mjs';

const manifest = JSON.parse(await readFile('dist-web/asset-manifest.json'));
assert.deepEqual(manifest, JSON.parse(await readFile('web-build/current.json')));
const pages = Object.keys(manifest.pages);
const browser = await chromium.launch();
const server = await serveWeb('dist-web');
const summary = {
  build: manifest.buildId, pages: pages.length, anchors: 0, labels: 0,
  duplicateIds: [], orphanLabels: [], missingPages: [], missingFragments: [],
  signedOut: {}, pageErrors: [], destinations: {}, missingResources: [],
};
function fileFor(pathname) {
  const name = pathname.slice(1) || 'index.html';
  return name.includes('.') ? name : name + '.html';
}
async function isolated() {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === server.origin
    ? route.continue() : route.abort());
  return context;
}
try {
  // Inspect markup before scripts run. Dynamic IDs and client-rendered anchors need separate checks.
  const context = await isolated();
  const parser = await context.newPage();
  const docs = new Map();
  for (const name of pages) {
    const html = await readFile('dist-web/' + name, 'utf8');
    assert.equal(createHash('sha256').update(html).digest('hex'), manifest.pages[name].sha256);
    const info = await parser.evaluate(source => {
      const doc = new DOMParser().parseFromString(source, 'text/html');
      const ids = [...doc.querySelectorAll('[id]')].map(node => node.id);
      const labels = [...doc.querySelectorAll('label[for]')];
      return {
        ids, duplicates: [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))],
        links: [...doc.querySelectorAll('a[href]')].map(link => link.getAttribute('href')),
        labels: labels.length, orphans: labels.filter(label => !label.control).map(label => label.htmlFor),
      };
    }, html);
    docs.set(name, info);
    summary.labels += info.labels;
    summary.duplicateIds.push(...info.duplicates.map(id => [name, id]));
    summary.orphanLabels.push(...info.orphans.map(id => [name, id]));
  }
  await context.close();
  for (const [name, info] of docs) {
    for (const href of info.links) {
      const url = new URL(href, server.origin + '/' + name);
      if (url.origin !== server.origin) continue;
      summary.anchors++;
      const target = docs.get(fileFor(url.pathname));
      if (!target) summary.missingPages.push([name, href]);
      else if (url.hash && !target.ids.includes(decodeURIComponent(url.hash.slice(1)))) {
        summary.missingFragments.push([name, href]);
      }
    }
    const signedOut = await isolated();
    await signedOut.addInitScript(installSignedOutClient);
    const page = await signedOut.newPage();
    page.on('pageerror', error => summary.pageErrors.push([name, error.name, error.message]));
    const response = await page.goto(server.origin + '/' + name.replace(/\.html$/, ''), { waitUntil: 'commit' });
    assert.equal(response.status(), 200, name);
    await page.waitForLoadState('networkidle');
    summary.signedOut[name] = fileFor(new URL(page.url()).pathname);
    await signedOut.close();
  }
  for (const [role, destination] of Object.entries({
    student: '/index.html', teacher: '/teacher.html', admin: '/admin.html',
    school_admin: '/school-admin', content_admin: '/content.html',
  })) {
    const roleContext = await isolated();
    await roleContext.addInitScript(role => {
      const user = { id: 'synthetic' };
      const query = { select: () => query, eq: () => query, maybeSingle: async () =>
        ({ data: { role, account_status: 'active' }, error: null }) };
      window.__haieduSupabaseClient = {
        auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user } } }),
          getUser: async () => ({ data: { user } }) },
        from: () => query,
      };
    }, role);
    const page = await roleContext.newPage();
    await page.route(url => url.origin === server.origin && url.pathname === destination,
      route => route.fulfill({ contentType: 'text/html', body: '<title>Destination</title>' }));
    await page.goto(server.origin + '/account-access', { waitUntil: 'commit' });
    await page.waitForURL(server.origin + destination);
    assert(docs.has(fileFor(destination)));
    summary.destinations[role] = new URL(page.url()).pathname;
    await roleContext.close();
  }
  summary.missingResources = [...new Set(server.requests.filter(r => r.status === 404).map(r => r.path))].sort();
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await browser.close();
  await server.close();
}
