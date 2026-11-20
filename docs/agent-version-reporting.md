# Agent version reporting

`Device.info.version` reports the running background service build, not the Windows
installed-app display name or the latest ToolVersion catalog entry. An installed desktop
can be newer than a still-running service; offline inventory can also be stale.

Previously the service maintained a separate version literal, and heartbeat sent only
`online`. Already registered devices could retain null/old versions after upgrades.

Service build/test/package now stamp AGENT_VERSION from the desktop package manifest.
Registration and heartbeat explicitly report that build constant rather than cached config.
Backend heartbeat accepts optional `version` and updates only `info.version`, preserving
Factory/Part/username. Legacy requests without version preserve the stored value;
invalid or null version is rejected. Local protocol version remains 2.

Deploy backend first, then set the intended desktop release version and build the Windows
installer using `npm run build:win`. This invokes service packaging and version stamping.
Direct `tsc` bypasses stamping. Verify installation actually restarts the service, compare
local `/status` version and backend info.version after startup or the next five-minute heartbeat.

The current release is whatever desktop/package.json declares; no release bump is included.
Do not backfill offline devices by guessing versions from installed software. This fix does
not authenticate/attest binaries, restart installed services, or modify production records.

Validation: service `npm test` covers stamp generation and stale/null config reporting;
backend `node --test test/agentVersion.test.js` covers nested updates and legacy requests.
