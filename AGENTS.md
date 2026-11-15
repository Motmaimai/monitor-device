# Monitor Device — Agent Routing & Context Budget

This file describes task routing for Claude Code and other coding agents. It is not an automatic subagent registration file; use Claude Code's supported agent configuration if actual subagents are desired.

## Routing table
| Task area | Primary scope | Check dependencies |
|---|---|---|
| API, auth, database, telemetry ingestion | `backend/` | Frontend/agent API callers |
| Dashboard, tables, UI, roles display | `frontend/` | Backend endpoints and permissions |
| Windows service, monitoring, inventory, USB policy | `it-agent/app/agent-services/` | Backend ingestion, desktop IPC |
| Electron window, tray, desktop interaction | `it-agent/app/desktop/` | Agent services, IPC, backend |
| Architecture, documentation | `docs/` | Only modules referenced by task |

## Shared agent rules
1. Identify exact task scope; do not scan the entire repository by default.
2. Use available Context Mode tools for focused retrieval and compressed output; fall back to ordinary scoped file search if unavailable.
3. Check filenames/symbols, then read relevant snippets, callers and tests.
4. Before editing, verify existing conventions and public contracts.
5. Edit the smallest set of files. Do not refactor unrelated code.
6. Validate the affected module using scripts found in its manifest.
7. Provide a concise handoff: files touched, contract changes, tests, remaining risks.
8. Never assume a subagent or plugin is installed; verify availability.

## Backend specialist
Owns routes/controllers, services, models, database access, auth and telemetry processing. Check schema compatibility and input validation. Do not change payloads without checking consumers.

## Frontend specialist
Owns React pages, components, state and UX. Preserve existing UI conventions, responsive behavior, loading/error/empty states, and accessibility. Avoid duplicating backend business logic.

## Windows services specialist
Owns background monitoring and device control. Prioritize predictable service lifecycle, least privilege, bounded resource use, resilient networking, safe device/USB handling and actionable logs. Verify Windows-specific behavior before proposing commands.

## Electron desktop specialist
Owns desktop UI, tray, startup integration and IPC. Keep privileged operations out of untrusted renderer code. Validate IPC inputs and avoid exposing unrestricted Node APIs to renderer content.

## Cross-module workflow
For changes spanning modules, define the contract first, implement the producer, update consumers, then run focused integration checks. Keep handoffs small; avoid copying full source files between agents.

## Context budget
- Initial discovery: directory/file names, package scripts, symbols, 3–8 relevant files.
- Further reading: only as justified by imports, callers, errors or test failures.
- Command output: use targeted filters, but retain the actual error and surrounding context.
- End-of-task summary: short and specific; no repeated long code excerpts.

## Forbidden shortcuts
- Claiming tests passed when not run.
- Inventing package scripts, endpoints or Context Mode tools.
- Reading or changing secrets unnecessarily.
- Destructive DB operations or production changes without approval.
- Disabling security/USB protections to make a test pass.
