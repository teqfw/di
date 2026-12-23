import assert from 'node:assert/strict';
import {describe, it} from 'node:test';

import Container from '@teqfw/di';
import * as GraphRoot from './fixture/GraphRoot.mjs';
import * as Child from './fixture/Child.mjs';
import * as Leaf from './fixture/Leaf.mjs';
import * as PolicyPreprocessor from './fixture/PolicyPreprocessor.mjs';
import * as Root from './fixture/Root.mjs';

const config = {namespaces: [{prefix: 'Fx_', target: '/static', defaultExt: '.mjs'}]};

/** @returns {Map<string, object>} */
function graphModules() {
    return new Map(/** @type {Array<[string, object]>} */ ([
        ['/static/GraphRoot.mjs', GraphRoot],
        ['/static/Child.mjs', Child],
        ['/static/Leaf.mjs', Leaf],
    ]));
}

describe('Integration 11: statically supplied modules', () => {
    it('resolves transitive declarations with normal lifestyles, hardening and introspection', async () => {
        const container = new Container({...config, introspection: true}, {modules: graphModules()});
        const first = await container.get('Fx_GraphRoot$');
        const second = await container.get('Fx_GraphRoot$');
        const transient = await container.get('Fx_GraphRoot$$');
        const another = await container.get('Fx_GraphRoot$$');
        assert.strictEqual(first, second);
        assert.notStrictEqual(transient, another);
        assert.notStrictEqual(transient.child, another.child);
        assert.strictEqual(first.child.leaf, Leaf);
        assert.equal(first.child.leaf.value, 'leaf-value');
        assert.equal(Object.isFrozen(first), true);
        const observation = /** @type {any} */ (container.getIntrospection());
        assert.equal(observation.explanation.outcome, 'success');
        assert.equal(observation.graph.nodes.length, 3);
        assert.equal(await container.get('Fx_Leaf__value'), 'leaf-value');
    });

    it('takes a constructor-time snapshot and retains namespace identity', async () => {
        const modules = graphModules();
        const container = new Container(config, {modules});
        modules.clear();
        modules.set('/static/GraphRoot.mjs', Root);
        const result = await container.get('Fx_GraphRoot$');
        assert.equal(result.name, 'graph-root');
        assert.strictEqual(result.child.leaf, Leaf);
    });

    it('fails on absent entries, including an empty registry, without poisoning later entries', async () => {
        const modules = graphModules();
        const container = new Container(config, {modules});
        await assert.rejects(container.get('Fx_Missing$'), /Module not found in static registry.*\/static\/Missing\.mjs/);
        assert.equal((await container.get('Fx_GraphRoot$')).name, 'graph-root');
        const empty = new Container({}, {modules: new Map()});
        await assert.rejects(empty.get('node:path'), /Module not found in static registry.*node:path/);
    });

    it('uses the same registry to materialize policy and resolve its substituted target', async () => {
        const modules = new Map([
            ['/static/PolicyPreprocessor.mjs', PolicyPreprocessor],
            ['/static/Root.mjs', Root],
        ]);
        const container = new Container({...config, preprocessors: ['Fx_PolicyPreprocessor$']}, {modules});
        assert.deepEqual(await container.get('Fx_ConfigAlias$'), {name: 'root'});
        const missingPolicy = new Container({...config, preprocessors: ['Fx_PolicyPreprocessor$']}, {modules: new Map()});
        await assert.rejects(missingPolicy.get('Fx_ConfigAlias$'), /Module not found in static registry.*PolicyPreprocessor\.mjs/);
    });
});
