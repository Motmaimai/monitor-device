/**
 * AGENT_VERSION is stamped from desktop/package.json by scripts/sync-version.mjs during
 * build/test/package and reported as info.version. PROTOCOL_VERSION describes the local HTTP API used by the
 * desktop app (see IT_AGENT_COMMUNICATION_CONTRACT.md); bump it on incompatible changes.
 */
export const AGENT_VERSION = '1.3.1';
export const PROTOCOL_VERSION = 2;
export const SERVICE_NAME = 'ITAgentBackgroundService';
export const LOCAL_PORT = 54321;
