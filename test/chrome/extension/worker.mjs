// The runner copies the built browser distribution to this path in the unpacked extension.
// @ts-ignore -- this file exists only in the temporary extension.
import Container from './di.mjs';
import * as Root from './modules/Root.mjs';
import * as Child from './modules/Child.mjs';
import * as Leaf from './modules/Leaf.mjs';
// Establish that the unregistered namespace is statically importable in this worker.
import * as Unregistered from './modules/Unregistered.mjs';

/** @param {unknown} condition @param {string} message */
function assert(condition, message) {
    if (!condition) throw new Error(message);
}

/** @returns {Promise<string>} */
async function verify() {
    assert(typeof Unregistered.default === 'function', 'Unregistered fixture must be importable');
    const modules = new Map(/** @type {Array<[string, object]>} */ ([
        ['./modules/Root.mjs', Root],
        ['./modules/Child.mjs', Child],
        ['./modules/Leaf.mjs', Leaf],
    ]));
    const container = new Container({namespaces: [{prefix: 'Fx_', target: './modules', defaultExt: '.mjs'}]}, {modules});
    const first = await container.get('Fx_Root$');
    const again = await container.get('Fx_Root$');
    const transient = await container.get('Fx_Root$$');
    const another = await container.get('Fx_Root$$');
    assert(first === again, 'Singleton must retain identity');
    assert(transient !== another && transient.child !== another.child, 'Transient must produce fresh values');
    assert(first.child.leaf === transient.child.leaf, 'Transitive Singleton must retain identity');
    assert(first.child.leaf.name === 'leaf', 'Transitive dependency must resolve');
    let error = '';
    try {
        await container.get('Fx_Unregistered$');
    } catch (caught) {
        error = String(caught);
    }
    assert(error.includes("Module not found in static registry: './modules/Unregistered.mjs'"), 'Missing key must fail without dynamic fallback: ' + error);
    return 'MV3 static module resolution passed';
}

// Keep a settled result so Playwright can observe failures even if it attaches later.
/** @type {any} */ (globalThis).diTestResult = verify().then(
    (message) => ({ok: true, message}),
    (error) => ({ok: false, message: String(error?.stack ?? error)}),
);
