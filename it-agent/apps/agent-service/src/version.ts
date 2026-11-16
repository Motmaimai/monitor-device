/**
 * AGENT_VERSION is reported to the backend as info.version (shown in the web UI); it keeps the
 * value the agent has always sent. PROTOCOL_VERSION describes the local HTTP API used by the
 * desktop app (see IT_AGENT_COMMUNICATION_CONTRACT.md); bump it on incompatible changes.
 */
export const AGENT_VERSION = '1.3.0';
export const PROTOCOL_VERSION = 2;
export const SERVICE_NAME = 'ITAgentBackgroundService';
export const LOCAL_PORT = 54321;
