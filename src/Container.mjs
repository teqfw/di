// @ts-check

/**
 * @namespace TeqFw_Di_Container
 * @description Public DI Container facade and multi-entry resolution boundary.
 */

import TeqFw_Di_Parser from './Parser.mjs';
import {Factory as TeqFw_Di_Dto_Container_Config_Factory} from './Dto/Container/Config.mjs';
import {Factory as TeqFw_Di_Dto_DepId_Factory} from './Dto/DepId.mjs';
import {Factory as TeqFw_Di_Dto_ModuleRouter_Config_Factory} from './Dto/ModuleRouter/Config.mjs';
import TeqFw_Di_Container_Canonicalizer from './Container/Canonicalizer.mjs';
import {configureContainer} from './Container/Configurator.mjs';
import TeqFw_Di_Container_Hardener from './Container/Hardener.mjs';
import TeqFw_Di_Container_Lifecycle from './Container/Lifecycle.mjs';
import TeqFw_Di_Container_ModuleLoader from './Container/ModuleLoader.mjs';
import TeqFw_Di_Container_ModuleRouter from './Container/ModuleRouter.mjs';
import TeqFw_Di_Container_Postprocessor from './Container/Postprocessor.mjs';
import TeqFw_Di_Container_Producer from './Container/Producer.mjs';
import TeqFw_Di_Container_Wrapper from './Container/Wrapper.mjs';
import {createNoopObserver, createObserver} from './Container/Observer.mjs';
import {executeResolution} from './Container/Resolution.mjs';
import TeqFw_Di_Enum_ObservationEvent from './Enum/ObservationEvent.mjs';
import TeqFw_Di_Internal_Logger, {TeqFw_Di_Internal_Logger_Noop} from './Internal/Logger.mjs';
import {buildDependencyKey} from './Internal/DependencyKey.mjs';

/** @typedef {'Configuring'|'Preparing'|'Running'|'Failed'} TeqFw_Di_Container_State */
/** @typedef {import('./Dto/Container/Config.mjs').default} TeqFw_Di_Dto_Container_Config */
/** @typedef {import('./Dto/Container/Config.mjs').Factory} TeqFw_Di_Dto_Container_Config__Factory */
/** @typedef {import('./Dto/ModuleRouter/Config.mjs').Factory} TeqFw_Di_Dto_ModuleRouter_Config__Factory */

/**
 * Public Container facade. Construction captures immutable declarative policy;
 * its first public `get()` materializes policy and starts the first entry.
 */
export default class TeqFw_Di_Container {
    /**
     * @param {TeqFw_Di_Container_ConfigInput} [data]
     * @param {TeqFw_Di_Container_LoadingOptions} [loading]
     */
    constructor(data = {}, loading = {}) {
        /** @type {ReadonlyMap<string, object>|undefined} */
        const modules = loading.modules === undefined ? undefined : new Map(loading.modules);
        /** @type {TeqFw_Di_Container_State} */
        let state = 'Configuring';
        /** @type {Map<string, unknown>} */
        const testSubstitutionRegistry = new Map();
        /** @type {Array<{specifier: string, value: unknown}>} */
        const registeredTestSubstitutions = [];
        let testMode = false;
        /** @type {any[]} */
        const entrySnapshots = [];
        /** @type {object|null} */
        let introspectionSnapshot = null;
        let nextEntryId = 0;
        let entryActive = false;
        /** @type {Array<{specifier: string, promise: Promise<any>, delivery: Promise<{success: boolean, error?: unknown}>, resolve: (value: any) => void, reject: (error: unknown) => void, onDelivery: () => void, onDeliveryFailure: (error: unknown) => void}>} */
        const entryQueue = [];
        let draining = false;
        /** @type {Promise<void>|null} */
        let preparationPromise = null;
        /** @type {any} */
        let resolutionContext = null;
        /** @type {TeqFw_Di_Dto_Container_Config__Factory} */
        const containerConfigFactory = new TeqFw_Di_Dto_Container_Config_Factory();
        const config = containerConfigFactory.create(data);
        /** @type {TeqFw_Di_Dto_ModuleRouter_Config__Factory} */
        const moduleRouterConfigFactory = new TeqFw_Di_Dto_ModuleRouter_Config_Factory();
        /** @type {TeqFw_Di_Parser} */
        const parser = new TeqFw_Di_Parser();
        /** @type {TeqFw_Di_Dto_DepId__Factory} */
        const depIdFactory = new TeqFw_Di_Dto_DepId_Factory();
        /** @type {TeqFw_Di_Container_Canonicalizer} */
        const canonicalizer = new TeqFw_Di_Container_Canonicalizer({parser, depIdFactory});
        /** @type {TeqFw_Di_Container_Postprocessor} */
        const postprocessor = new TeqFw_Di_Container_Postprocessor();
        /** @type {TeqFw_Di_Container_Producer} */
        const producer = new TeqFw_Di_Container_Producer();
        /** @type {TeqFw_Di_Container_Wrapper} */
        const wrapper = new TeqFw_Di_Container_Wrapper();
        /** @type {TeqFw_Di_Container_Hardener} */
        const hardener = new TeqFw_Di_Container_Hardener();
        /** @type {TeqFw_Di_Internal_Logger_Contract} */
        const logger = config.logging ? new TeqFw_Di_Internal_Logger() : TeqFw_Di_Internal_Logger_Noop;
        const introspectionEnabled = config.introspection;
        if (typeof parser.setLogger === 'function') parser.setLogger(logger);

        /**
         * Looks up a test substitution by effective identity.
         *
         * @param {TeqFw_Di_Dto_DepId} depId
         * @returns {{found: boolean, value: unknown}}
         */
        const findMock = function (depId) {
            const key = buildDependencyKey(depId);
            return {found: testSubstitutionRegistry.has(key), value: testSubstitutionRegistry.get(key)};
        };

        /**
         * Finalizes registered substitutions against the complete preprocessing
         * policy and installs the resulting effective-identity registry.
         *
         * @returns {void}
         */
        const finalizeTestSubstitutions = function () {
            // Map insertion preserves the established last-registration-wins behavior.
            /** @type {Map<string, unknown>} */
            const finalized = new Map();
            for (const substitution of registeredTestSubstitutions) {
                const depId = canonicalizer.canonicalize(substitution.specifier).effective;
                finalized.set(buildDependencyKey(depId), substitution.value);
            }
            testSubstitutionRegistry.clear();
            for (const [key, value] of finalized) testSubstitutionRegistry.set(key, value);
        };

        /** @returns {void} */
        const assertConfigurationStage = function () {
            if (state !== 'Configuring') throw new Error('Container configuration is locked.');
        };

        /** @returns {void} */
        this.enableTestMode = function () {
            assertConfigurationStage();
            testMode = true;
        };

        /**
         * Retains a test substitution for finalization after preparation.
         *
         * @param {string} specifier
         * @param {unknown} value
         * @returns {void}
         */
        this.register = function (specifier, value) {
            assertConfigurationStage();
            if (testMode !== true) throw new Error('Container test mode is disabled.');
            registeredTestSubstitutions.push({specifier, value});
        };

        /**
         * Returns immutable snapshots for completed entry resolutions. The
         * top-level graph, trace, and explanation describe the latest entry;
         * `entries` preserves the complete entry history.
         *
         * @returns {object|null}
         */
        this.getIntrospection = function () {
            return introspectionSnapshot;
        };

        /**
         * Publishes the completed entry and refreshes the Container-level
         * introspection projection.
         *
         * @param {ReturnType<typeof createObserver>} observer
         * @returns {void}
         */
        const publishEntry = function (observer) {
            if (!introspectionEnabled) return;
            const snapshot = /** @type {any} */ (observer.getSnapshot());
            if (snapshot === null) return;
            entrySnapshots.push(snapshot);
            const latest = snapshot;
            const entries = Object.freeze([...entrySnapshots]);
            const entrySummary = Object.freeze(entries.map((entry) => {
                const explanation = /** @type {{entryId: string, requestedSpecifier: string, outcome: string, containerState: string}} */ (entry.explanation);
                return Object.freeze({
                    entryId: explanation.entryId,
                    requestedSpecifier: explanation.requestedSpecifier,
                    outcome: explanation.outcome,
                    containerState: explanation.containerState,
                });
            }));
            introspectionSnapshot = Object.freeze({
                ...latest,
                entries,
                explanation: Object.freeze({...latest.explanation, entries: entrySummary}),
            });
        };

        /** @returns {Promise<void>} */
        const prepare = async function () {
            logger.log('Container.configuration: materializing declared policy.');
            const moduleRouterConfig = moduleRouterConfigFactory.create({namespaces: [...config.namespaces]});
            const moduleRouter = new TeqFw_Di_Container_ModuleRouter({config: moduleRouterConfig, logger});
            const moduleLoader = new TeqFw_Di_Container_ModuleLoader({logger, modules});
            const lifecycle = new TeqFw_Di_Container_Lifecycle(logger);
            await configureContainer({config, canonicalizer, moduleRouter, moduleLoader, producer, wrapper, hardener, postprocessor, logger, enqueue: requestEntry});
            finalizeTestSubstitutions();
            resolutionContext = {
                canonicalizer, lifecycle, moduleRouter, moduleLoader, producer, postprocessor, wrapper, hardener,
                findMock, logger, enqueue: /** @type {(specifier: string) => Promise<any>} */ ((specifier) => requestEntry(specifier)),
            };
            logger.log('Container.transition: Preparing -> Running.');
            state = 'Running';
        };

        /**
         * @param {unknown} error
         * @returns {void}
         */
        const failPreparation = function (error) {
            logger.error('Container.transition: Preparing -> Failed.', error);
            state = 'Failed';
            for (const request of entryQueue.splice(0)) request.reject(error);
        };

        /** @param {string} specifier @returns {Promise<any>} */
        const requestEntry = (/** @type {string} */ specifier) => this.get(specifier);

        /** @returns {Promise<void>} */
        const drainQueue = async function () {
            if (draining || (state !== 'Running')) return;
            draining = true;
            try {
                while (entryQueue.length > 0) {
                    const request = /** @type {NonNullable<typeof entryQueue[number]>} */ (entryQueue.shift());
                    entryActive = true;
                    const entryId = `entry-${nextEntryId++}`;
                    const observer = introspectionEnabled ? createObserver(request.specifier, entryId) : createNoopObserver();
                    if (entryId === 'entry-0') {
                        observer.record(TeqFw_Di_Enum_ObservationEvent.STATE, {from: 'Preparing', to: 'Running'});
                    }
                    try {
                        const result = await executeResolution({...resolutionContext, observer, entryId}, request.specifier);
                        request.onDelivery = () => {
                            observer.record(TeqFw_Di_Enum_ObservationEvent.STATE, {from: 'Running', to: 'Running'});
                            observer.complete('success', state);
                            publishEntry(observer);
                        };
                        request.onDeliveryFailure = (error) => {
                            if ((result.rootCache === 'miss') && result.rootKey) resolutionContext.lifecycle.evict(result.rootKey);
                            observer.record(TeqFw_Di_Enum_ObservationEvent.FAILURE, {
                                nodeId: null,
                                stage: 'value exposure',
                                cause: error instanceof Error ? error.message : String(error),
                            });
                            observer.record(TeqFw_Di_Enum_ObservationEvent.STATE, {from: 'Running', to: 'Running'});
                            observer.complete('failure', state);
                            publishEntry(observer);
                        };
                        request.resolve(result.value);
                        const exposed = await request.delivery;
                        if (!exposed.success) logger.error('Container.entry: native value delivery failed.', exposed.error);
                    } catch (error) {
                        logger.error('Container.entry: resolution failed; Container remains Running.', error);
                        observer.record(TeqFw_Di_Enum_ObservationEvent.STATE, {from: 'Running', to: 'Running'});
                        observer.complete('failure', state);
                        publishEntry(observer);
                        request.reject(error);
                    } finally {
                        entryActive = false;
                    }
                }
            } finally {
                draining = false;
                if ((entryQueue.length > 0) && (state === 'Running')) void drainQueue();
            }
        };

        /**
         * Enqueues one public entry. The first call locks configuration before
         * returning, so all synchronous setup attempts observe the locked state.
         *
         * @param {string} specifier
         * @returns {Promise<any>}
         */
        this.get = function (specifier) {
            if (state === 'Failed') return Promise.reject(new Error('Container preparation failed; the Container is unusable.'));
            /** @type {(value: any) => void} */
            let resolveRequest = () => {};
            /** @type {(error: unknown) => void} */
            let rejectRequest = () => {};
            const result = new Promise((resolve, reject) => {
                resolveRequest = resolve;
                rejectRequest = reject;
            });
            /** @type {() => void} */
            let onDelivery = () => {};
            /** @type {(error: unknown) => void} */
            let onDeliveryFailure = () => {};
            /** @type {(value: {success: boolean, error?: unknown}) => void} */
            let completeDelivery = () => {};
            const delivery = new Promise((resolve) => {
                completeDelivery = resolve;
            });
            result.then(
                () => {
                    try {
                        onDelivery();
                    } catch {
                        // Observation publication must not alter a delivered value.
                    } finally {
                        completeDelivery({success: true});
                    }
                },
                (error) => {
                    try {
                        onDeliveryFailure(error);
                    } catch {
                        // Observation publication must not mask native delivery failure.
                    } finally {
                        completeDelivery({success: false, error});
                    }
                }
            );
            entryQueue.push({
                specifier,
                promise: result,
                delivery,
                resolve: resolveRequest,
                reject: rejectRequest,
                get onDelivery() { return onDelivery; },
                set onDelivery(fn) { onDelivery = fn; },
                get onDeliveryFailure() { return onDeliveryFailure; },
                set onDeliveryFailure(fn) { onDeliveryFailure = fn; },
            });
            if (state === 'Configuring') {
                state = 'Preparing';
                preparationPromise = prepare();
                void preparationPromise.then(() => drainQueue(), (error) => failPreparation(error));
            } else if (state === 'Running' && !entryActive) {
                void drainQueue();
            }
            return result;
        };
    }
}
