import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

test('static registry resolves dependencies in a real MV3 module ServiceWorker', {timeout: 60000}, async () => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'teqfw-di-mv3-'));
    const extension = path.join(temp, 'extension');
    /** @type {import('playwright').BrowserContext | undefined} */
    let context;
    try {
        await fs.cp(path.join(here, 'extension'), extension, {recursive: true});
        await fs.copyFile(path.join(root, 'dist/esm.js'), path.join(extension, 'di.mjs'));
        context = await chromium.launchPersistentContext(path.join(temp, 'profile'), {
            channel: 'chromium',
            headless: true,
            args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
        });
        const browser = context.browser();
        assert.ok(browser, 'Persistent context must have a browser');
        console.log(`Chromium ${browser.version()}`);
        const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', {timeout: 20000});
        assert.match(worker.url(), /^chrome-extension:\/\/[^/]+\/worker\.mjs$/);
        const result = await Promise.race([
            worker.evaluate(async () => await /** @type {any} */ (globalThis).diTestResult),
            new Promise((_, reject) => {
                const timer = setTimeout(() => reject(new Error('ServiceWorker assertions timed out')), 20000);
                timer.unref();
            }),
        ]);
        /** @type {{ok: boolean, message: string}} */
        const outcome = /** @type {any} */ (result);
        assert.ok(outcome, 'ServiceWorker did not start its test');
        assert.equal(outcome.ok, true, outcome.message);
        console.log(outcome.message);
    } finally {
        if (context) await context.close();
        await fs.rm(temp, {recursive: true, force: true});
    }
});
