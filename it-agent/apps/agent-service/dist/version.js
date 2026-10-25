"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LOCAL_PORT = exports.SERVICE_NAME = exports.PROTOCOL_VERSION = exports.AGENT_VERSION = void 0;
/**
 * AGENT_VERSION is reported to the backend as info.version (shown in the web UI); it keeps the
 * value the agent has always sent. PROTOCOL_VERSION describes the local HTTP API used by the
 * desktop app (see IT_AGENT_COMMUNICATION_CONTRACT.md); bump it on incompatible changes.
 */
exports.AGENT_VERSION = '1.2.6';
exports.PROTOCOL_VERSION = 2;
exports.SERVICE_NAME = 'ITAgentBackgroundService';
exports.LOCAL_PORT = 54321;
