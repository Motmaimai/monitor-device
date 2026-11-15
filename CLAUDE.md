# Monitor Device — Claude Code Project Instructions

## Project map
- `backend/`: Node.js backend API and MongoDB integration.
- `frontend/`: React web application.
- `it-agent/app/agent-services/`: Windows monitoring/background services.
- `it-agent/app/desktop/`: Electron desktop application.
- `docs/`: architecture, audits, change logs and implementation notes.

The repository is the source of truth. Verify frameworks, package scripts, APIs, data models and service behavior from actual files before changing them. Do not assume folder internals.

## Primary objective
Deliver small, correct, secure changes with minimal context and token usage. Preserve existing behavior and contracts unless explicitly requested.

## Context Mode policy
1. If Context Mode tools are installed and available, prefer them for repository discovery, scoped search, command output filtering and concise summaries. Discover actual tool names; do not invent commands or claim Context Mode is active without verification.
2. Start from the user's task. Identify the owning module before opening files.
3. Search filenames and symbols first; inspect only matching files and relevant line ranges.
4. Avoid reading entire directories, generated output, logs, lockfiles, `node_modules`, build artifacts or large JSON files unless necessary.
5. Limit initial exploration to the smallest useful set of files (typically 3–8); expand only when evidence requires it.
6. Summarize findings briefly: relevant paths, interfaces, constraints, next action. Do not repeat large source excerpts.
7. Read `AGENTS.md` for routing. Load module-specific guidance only for modules being edited.
8. Never hide failing tests or discard useful error details just to reduce tokens.

## Work process
1. **Scope**: Restate task internally and choose one or more affected modules.
2. **Inspect**: Check `git status`, relevant entry points, imports, callers, tests and existing conventions.
3. **Plan**: For nontrivial work, write a short plan with files likely to change and validation steps.
4. **Implement**: Make focused edits. Reuse existing patterns and dependencies.
5. **Validate**: Run targeted lint, typecheck, unit tests or builds using scripts confirmed in package manifests. Run broader checks only when justified.
6. **Report**: Summarize changed files, behavior, tests, risks and unresolved items concisely.

## Cross-module contracts
- Backend/API changes: inspect affected frontend and agent consumers before changing request/response schemas.
- Agent telemetry changes: inspect backend ingestion, persistence and web display paths.
- Authentication/authorization: enforce permissions on the server, not only in the UI.
- MongoDB changes: preserve existing data; do not drop collections, rewrite production data or introduce incompatible migrations without explicit approval.
- Windows service/USB/device control changes: inspect service privileges, lifecycle, rollback and error handling. Do not weaken security controls or disable protection silently.
- Avoid new dependencies unless needed; explain why when adding them.

## Security and reliability
- Never print or commit secrets, credentials, tokens, private keys or production device/user data.
- Do not modify `.env`, production configuration, deployment settings or destructive scripts without explicit request.
- Preserve Windows service startup/shutdown behavior, resource limits, retries and graceful recovery.
- Prefer bounded polling, debouncing and change detection to unnecessary high-frequency collection.
- Preserve compatibility with existing agent versions unless the task explicitly includes coordinated rollout.

## Response style
- Communicate in Vietnamese unless the user asks otherwise.
- Be concise and implementation-focused. Cite file paths when discussing changes.
- Do not output full file contents or huge command logs unless asked.
- Clearly distinguish verified facts from assumptions.

## Completion criteria
- Requested behavior implemented.
- Relevant consumers/contracts checked.
- Targeted validation executed or blockers stated.
- No unrelated files changed.
