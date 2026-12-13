# DevDock Backend Implementation TODO

Implementation checklist for wiring the React frontend (`src/`) to the Rust / Tauri 2.0 backend (`src-tauri/`) per `AGENTS.md`.

## Future Features

- Contributer Breakdown (and commit heatmap - grab the one from knit row counter/componetize it)
- GitLab/Github integration
- GitOx branch management
- Branch creation / quick pull

---

## 1. Versioned User-Level Configuration & Persistence

- [x] Define versioned config structs (`version: 1`) in Rust (`serde` / `serde_json`), preserving unknown fields (`#[serde(flatten)]`) so config upgrades never silently drop user data.
- [x] Resolve OS-appropriate user config directory via Tauri path APIs (`app.path().app_config_dir()`), never hardcoding user home paths or writing config into target repositories.
- [ ] Persist and load:
  - [x] `GlobalSettings` (discovery folders, `scriptLibraryPath`, `uvBinary`, PTY scrollback, confirmation rules, auto-expand PTY behavior)
  - [x] Custom `ContextGroup[]` and context-to-group assignments (keyed by canonical repository/worktree identity rather than display label)
  - [x] Registered operations across the frontend's actual `OperationSource` values (`script-library`, `discovered`, `local-project`, `ad-hoc`), including discovered-operation visibility overrides
  - [x] Per-project `OperationPreset` values and context-scoped environment overrides
  - [x] Centralized `LibraryScript` metadata
- [ ] Expose Tauri commands (thin handlers delegating to config module):
  - [x] `load_workbench_config`
  - [x] `save_global_settings`
  - [x] `create_group` / `rename_group` / `delete_group`
  - [x] `assign_context_group`
  - [x] `register_operation` / `remove_operation`
  - [x] `save_operation_preset` / `save_context_env_overrides`

---

## 2. Read-Only Git Repository & Worktree Discovery

- [x] Scan configured `discoveryFolders` read-only without modifying repository files.
- [x] Detect Git repositories and linked worktrees (`git worktree list --porcelain` or inspecting `.git` files/directories).
- [x] Treat each worktree as its own `WorkingContext` with distinct `workingDir` (`path`), `commonGitDir`, active `branch`, and `isWorktree` flag.
- [x] Expose repository discovery through a Tauri command with native folder selection via `tauri-plugin-dialog` for discovery folders.

---

## 3. Auto-Discovered Project Scripts (`OperationSource = "discovered"`)

- [ ] Add non-executing manifest parsers per working context (returning `DiscoveryOrigin` + task name + description/command preview):
  - [ ] `package-json`: parse `package.json` `scripts` map
  - [ ] `pyproject-poe`: parse `pyproject.toml` `[tool.poe.tasks]`
  - [ ] `pyproject-taskipy`: parse `pyproject.toml` `[tool.taskipy.tasks]`
  - [ ] `pyproject-nox`: inspect `noxfile.py` (`@nox.session` targets / `nox --list-json` when explicitly requested, or static AST/regex scan to avoid executing untrusted Python during discovery)
  - [ ] Optional: `makefile` / `justfile` target discovery
- [ ] Treat all discovered scripts as untrusted executable code—never execute them automatically during discovery.
- [ ] Support optional user-level visibility preferences (e.g., hiding noisy discovered scripts or assigning presets/confirmation flags in user config without editing repo manifests).

---

## 4. Centralized Script Library (`OperationSource = "script-library"`)

- [ ] Scan `scriptLibraryPath` (`~/.config/devdock/scripts` by default) to list available scripts (`uv` Python, `bash`, `node`).
- [ ] Parse optional script metadata (description, explicit dependencies, typed argument definitions) without executing scripts on scan.
- [ ] Expose `list_library_scripts` and `create_library_script` Tauri commands.

---

## 5. Local Project & Ad Hoc Operations

- [ ] **Local Project Scripts (`local-project`):** validate relative path resolves inside the selected `WorkingContext` directory and check existence/executable permissions before spawning.
- [ ] **Ad Hoc Operations (`ad-hoc`):** support the frontend's `command`, `python`, and `shell` kinds. Store registered inline Python or Shell bodies in user-level config and execute via stdin (`uv run -` / `bash -s`) or an app-owned temporary file with restrictive permissions—never writing files into the target repository. Keep one-off command execution distinct from saved script definitions.

---

## 6. Dynamic Argument Providers

- [ ] Keep provider logic isolated in a Rust provider module (separate from frontend UI controls).
- [ ] Implement `resolve_provider_choices(provider_name, context_id)` Tauri command:
  - [ ] `docker-images`: query `docker images --format "{{.Repository}}:{{.Tag}}"` with clean error reporting when Docker is unavailable/stopped.
  - [ ] Extensible registry for future providers (git branches/tags, compose services, etc.).

---

## 7. Process Execution, `portable-pty`, & Lifecycle Management

- [ ] Add `portable-pty` to `src-tauri/Cargo.toml` and build a backend `ProcessManager` stored in Tauri-managed state.
- [ ] Track active and recent runs keyed by `run_id`, `context_id`, `operation_id`, PID/PGID, and lifecycle status.
- [ ] Spawn commands using executable + `Vec<String>` arguments directly (avoiding shell string interpolation / command injection):
  - [ ] Set `cwd` to the active `WorkingContext` path (repository or worktree).
  - [ ] Merge context-specific environment overrides safely.
  - [ ] Resolve login-shell `PATH` on macOS/Linux (since GUI-launched desktop apps do not inherit interactive shell `PATH` for `uv`, `cargo`, `node`, `docker`, etc.).
- [ ] Support both execution modes:
  - [ ] PTY execution (`portable-pty`) with streamed output chunks via Tauri `Channel` or scoped events (`pty-output` keyed by `run_id`)—never buffering entire output in memory or sharing a single global stream.
  - [ ] Ordinary non-PTY process capture where structured output is more appropriate.
- [ ] Implement `resize_pty(run_id, cols, rows)` for xterm.js terminal resizing.
- [ ] Implement `stop_run(run_id)` to terminate the full process group (`SIGTERM` followed by `SIGKILL` fallback on macOS/Linux) so child processes are never orphaned.
- [ ] Hook Tauri window/app exit (`RunEvent::Exit`) to clean up all running child process groups on shutdown.
- [ ] Wire `run_ad_hoc_command(context_id, command)` for ad hoc commands in the PTY drawer.

---

## 8. Frontend Integration & Security Hardening

- [ ] Replace mock state in `src/workbenchData.ts` / `src/App.tsx` with Tauri `invoke` calls (`@tauri-apps/api/core`) and scoped event/channel listeners (cleaning up listeners on component unmount).
- [ ] Integrate real `xterm.js` inside `PtyDrawer` for ANSI rendering and resize synchronization.
- [ ] Support multiple simultaneous PTY runs in the UI: provide a selectable session/tab per `run_id`, keep output and status isolated when switching contexts, and expose per-run stop/clear/close controls without losing other active sessions.
- [ ] Enforce backend validation and confirmation checks before running `destructive` / state-modifying operations.
- [ ] Keep `src-tauri/capabilities/default.json` minimal—do not grant broad `shell` or `fs` permissions directly to the frontend webview.

---

## 9. Docker Workspace Backend Integration

The current `DockerWorkspace` and `dockerMockData.ts` are deliberately UI-only mock implementations. Keep them mock-only until Engine integration is in scope; when it is, replace mock state with backend queries and actions rather than moving Docker access into React.

- [ ] Add a Rust Docker service and narrow Tauri commands for connection/status, listing containers and images, container lifecycle actions, image pull/remove, Compose project actions, and container logs.
- [ ] Model daemon/context availability and errors explicitly so the UI can distinguish connected, unavailable, loading, and failed states. Do not report a successful refresh or action when the Docker daemon is unavailable.
- [ ] Suggested serializable API models, derived from `src/dockerMockData.ts` and `DockerWorkspace`:
  - [ ] `DockerConnectionInfo`: `available`, selected context, endpoint/socket (when safe to expose), Engine version, and a user-facing connection error.
  - [ ] `DockerContainerSummary`: stable container ID, name, image reference, normalized lifecycle/health state, status text, published ports, optional Compose project, created/started timestamps, and command.
  - [ ] `DockerContainerStats`: numeric CPU percentage and memory/network/block I/O byte counters (plus memory limit); format units in the frontend rather than returning UI-formatted strings.
  - [ ] `DockerImageSummary`: image ID, repository/tag references, size in bytes, creation timestamp, and container-use count or references.
  - [ ] `DockerComposeProjectSummary`: project name, associated container IDs, and derived running/stopped counts. Treat standalone containers as those without a Compose project label.
  - [ ] `DockerLogChunk`: container ID, timestamp, stream (stdout/stderr), and text; stream/follow logs and bound retained output instead of loading unbounded logs into memory.
- [ ] Return typed action results/errors for start, stop, restart, pause/unpause, remove, pull, and Compose start/stop/restart. Require confirmation for destructive removals; reject image removal while it is in use, or surface the Engine's actionable error.
- [ ] Stream image-pull progress and followed container logs through a scoped Tauri channel/event associated with the requested operation/container; support cancellation and listener cleanup.
- [ ] Keep Docker runtime state ephemeral. Do not persist containers, images, metrics, or logs in workbench configuration; query the selected Engine context on refresh and after actions.

## 10. Project Dev Pipeline Persistence & Execution

`ProjectCheckPipelineDesigner` currently stores stage definitions in `App.tsx` memory, keyed by `repoName`, and simulates every job as passed after a timeout. Persist the definition per repository and execute its referenced operations through the same backend process manager as individual runs.

- [ ] Add Tauri commands to load/save a pipeline definition and start/cancel a pipeline run. Validate that referenced operation IDs exist and are visible/applicable to the selected repository before execution.
- [ ] Suggested serializable models, corresponding to `CheckPipelineStage` and the current stage/job execution semantics:
  - [ ] `ProjectPipeline`: stable ID, repository identity, ordered stages, and update timestamp.
  - [ ] `PipelineStage`: stable ID, name, and ordered jobs. Stages run sequentially; jobs within a stage run concurrently.
  - [ ] `PipelineJob`: stable ID and referenced operation ID. Resolve each operation using the selected working context; persist argument/preset choices only if the editor adds them.
  - [ ] `PipelineRun`: run ID, pipeline ID/revision snapshot, working-context identity/path/branch, status, start/end timestamps, and ordered stage results.
  - [ ] `PipelineJobRun`: job and operation IDs, linked process/run ID, status (`queued`, `running`, `passed`, `failed`, `cancelled`, `skipped`), start/end timestamps, exit code, and error summary.
- [ ] Key saved pipelines by canonical repository identity (shared across its worktrees), not display name or `repoName` alone; record the specific `WorkingContext` used for each run.
- [ ] Define failure semantics: by default mark the failing job/stage and skip later stages, while allowing already-started parallel jobs to finish or be cancelled cleanly. Support user cancellation and report partial results instead of showing an unconditional passed state.
- [ ] Reuse operation validation, destructive-operation confirmation, output streaming, and process cleanup from single-operation execution. Preserve per-job output association and allow the UI to show progress and inspect each result.
- [ ] Keep pipeline definitions in versioned user-level configuration. Treat execution history as runtime/run-summary data, separate from the durable pipeline definition; do not persist live process handles.

## 11. Suggested Shared Backend Data Model

Keep the Rust/TypeScript boundary explicit and versioned. These are domain-model suggestions, not a requirement to duplicate frontend-only presentation fields or to introduce a database:

- [ ] `WorkbenchConfig { schema_version, settings, groups, context_group_assignments, operations, operation_overrides, context_environment, project_pipelines }`. Store JSON under the OS application config directory. Preserve unrecognized config fields during load/save and report malformed data rather than silently resetting it.
- [ ] `RepositoryIdentity { canonical_path, common_git_dir }` for repository-wide configuration; `WorkingContext` adds the specific worktree path, branch, worktree flag, and group assignment. Re-discover live Git metadata instead of treating saved labels/branches as authoritative.
- [ ] `OperationDefinition` with a tagged source matching the frontend union (`script-library`, `discovered`, `local-project`, `ad-hoc`), typed arguments, mode, and destructive flag. Keep discovered manifest data read-only; save user changes such as hidden state/presets as overlays keyed by stable repository identity and operation identity.
- [ ] `OperationPreset` and `ContextEnvironmentOverrides` scoped to stable operation/context identities. Avoid using repository display names as keys.
- [ ] `ExecutionRequest`, `RunSummary`, and `RunEvent` shared by regular operations and pipeline jobs: context, operation, validated argument values, lifecycle status, timestamps, exit code, and output stream reference/chunks. Keep process handles and PTY readers only in managed runtime state.
- [ ] Add serde round-trip and migration tests for config versioning, unknown-field preservation, source serialization, repository/worktree scoping, and pipeline result statuses before replacing the mock fixtures.

### Stored Configuration JSON Schema Mockup

This draft describes the durable user-level JSON aggregate, not a required database schema. Tighten constraints and add migrations alongside the Rust structs. Preserve unknown fields at each persisted object so a newer app version does not erase data written by an older one. Never store secret environment values in plaintext; persist secure-store references instead.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "urn:devdock:workbench-config:v1",
  "title": "WorkbenchConfig",
  "type": "object",
  "required": [
    "schemaVersion",
    "settings",
    "groups",
    "contextGroupAssignments",
    "libraryScripts",
    "operations",
    "operationOverrides",
    "contextEnvironment",
    "projectPipelines"
  ],
  "properties": {
    "schemaVersion": { "const": 1 },
    "settings": { "$ref": "#/$defs/GlobalSettings" },
    "groups": {
      "type": "array",
      "items": { "$ref": "#/$defs/ContextGroup" }
    },
    "contextGroupAssignments": {
      "type": "array",
      "items": { "$ref": "#/$defs/ContextGroupAssignment" }
    },
    "libraryScripts": {
      "type": "array",
      "items": { "$ref": "#/$defs/LibraryScript" }
    },
    "operations": {
      "type": "array",
      "items": { "$ref": "#/$defs/OperationDefinition" }
    },
    "operationOverrides": {
      "type": "array",
      "items": { "$ref": "#/$defs/OperationOverride" }
    },
    "contextEnvironment": {
      "type": "array",
      "items": { "$ref": "#/$defs/ContextEnvironmentOverride" }
    },
    "projectPipelines": {
      "type": "array",
      "items": { "$ref": "#/$defs/ProjectPipeline" }
    }
  },
  "additionalProperties": true,
  "$defs": {
    "RepositoryIdentity": {
      "type": "object",
      "required": ["canonicalPath", "commonGitDir"],
      "properties": {
        "canonicalPath": { "type": "string" },
        "commonGitDir": { "type": "string" }
      },
      "additionalProperties": true
    },
    "GlobalSettings": {
      "type": "object",
      "required": [
        "discoveryFolders",
        "scriptLibraryPath",
        "uvBinary",
        "scrollbackLines",
        "confirmModifyingOps",
        "autoExpandPtyOnRun"
      ],
      "properties": {
        "discoveryFolders": { "type": "array", "items": { "type": "string" } },
        "scriptLibraryPath": { "type": "string" },
        "uvBinary": { "type": "string" },
        "scrollbackLines": { "type": "integer", "minimum": 1 },
        "confirmModifyingOps": { "type": "boolean" },
        "autoExpandPtyOnRun": { "type": "boolean" }
      },
      "additionalProperties": true
    },
    "ContextGroup": {
      "type": "object",
      "required": ["id", "name"],
      "properties": {
        "id": { "type": "string" },
        "name": { "type": "string" }
      },
      "additionalProperties": true
    },
    "ContextGroupAssignment": {
      "type": "object",
      "required": ["repository", "contextPath", "groupId"],
      "properties": {
        "repository": { "$ref": "#/$defs/RepositoryIdentity" },
        "contextPath": {
          "type": "string",
          "description": "Canonical path of this repository/worktree context"
        },
        "groupId": { "type": "string" }
      },
      "additionalProperties": true
    },
    "LibraryScript": {
      "type": "object",
      "required": ["id", "name", "relativePath", "runtime", "description", "dependencies"],
      "properties": {
        "id": { "type": "string" },
        "name": { "type": "string" },
        "relativePath": { "type": "string" },
        "runtime": { "enum": ["uv", "bash", "node"] },
        "description": { "type": "string" },
        "dependencies": { "type": "array", "items": { "type": "string" } }
      },
      "additionalProperties": true
    },
    "OperationDefinition": {
      "type": "object",
      "required": ["id", "name", "category", "source", "mode", "args", "presets"],
      "properties": {
        "id": { "type": "string" },
        "name": { "type": "string" },
        "category": { "enum": ["Quality", "Dev", "Build", "Containers", "Maintenance"] },
        "description": { "type": "string" },
        "source": { "enum": ["script-library", "discovered", "local-project", "ad-hoc"] },
        "mode": { "enum": ["one-shot", "long-running"] },
        "destructive": { "type": "boolean" },
        "ownerRepository": { "$ref": "#/$defs/RepositoryIdentity" },
        "args": { "type": "array", "items": { "$ref": "#/$defs/OperationArg" } },
        "presets": { "type": "array", "items": { "$ref": "#/$defs/OperationPreset" } }
      },
      "additionalProperties": true
    },
    "OperationArg": {
      "type": "object",
      "required": ["key", "label", "flag", "type", "defaultValue"],
      "properties": {
        "key": { "type": "string" },
        "label": { "type": "string" },
        "flag": { "type": "string" },
        "type": { "enum": ["text", "number", "boolean", "select", "path", "dynamic"] },
        "defaultValue": {
          "oneOf": [{ "type": "string" }, { "type": "number" }, { "type": "boolean" }]
        },
        "options": { "type": "array", "items": { "type": "string" } },
        "providerName": { "type": "string" }
      },
      "additionalProperties": true
    },
    "OperationPreset": {
      "type": "object",
      "required": ["id", "name", "values"],
      "properties": {
        "id": { "type": "string" },
        "name": { "type": "string" },
        "values": {
          "type": "object",
          "additionalProperties": {
            "oneOf": [{ "type": "string" }, { "type": "number" }, { "type": "boolean" }]
          }
        }
      },
      "additionalProperties": true
    },
    "OperationOverride": {
      "type": "object",
      "required": ["operationId"],
      "properties": {
        "operationId": { "type": "string" },
        "repository": { "$ref": "#/$defs/RepositoryIdentity" },
        "hidden": { "type": "boolean" },
        "presets": { "type": "array", "items": { "$ref": "#/$defs/OperationPreset" } }
      },
      "additionalProperties": true
    },
    "ContextEnvironmentOverride": {
      "type": "object",
      "required": ["repository", "contextPath", "variables"],
      "properties": {
        "repository": { "$ref": "#/$defs/RepositoryIdentity" },
        "contextPath": { "type": "string" },
        "variables": {
          "type": "object",
          "additionalProperties": {
            "oneOf": [
              {
                "type": "object",
                "required": ["value"],
                "properties": { "value": { "type": "string" } },
                "additionalProperties": false
              },
              {
                "type": "object",
                "required": ["secretRef"],
                "properties": { "secretRef": { "type": "string" } },
                "additionalProperties": false
              }
            ]
          }
        }
      },
      "additionalProperties": true
    },
    "ProjectPipeline": {
      "type": "object",
      "required": ["id", "repository", "stages", "updatedAt"],
      "properties": {
        "id": { "type": "string" },
        "repository": { "$ref": "#/$defs/RepositoryIdentity" },
        "stages": { "type": "array", "items": { "$ref": "#/$defs/PipelineStage" } },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "additionalProperties": true
    },
    "PipelineStage": {
      "type": "object",
      "required": ["id", "name", "jobs"],
      "properties": {
        "id": { "type": "string" },
        "name": { "type": "string" },
        "jobs": { "type": "array", "items": { "$ref": "#/$defs/PipelineJob" } }
      },
      "additionalProperties": true
    },
    "PipelineJob": {
      "type": "object",
      "required": ["id", "operationId"],
      "properties": {
        "id": { "type": "string" },
        "operationId": { "type": "string" }
      },
      "additionalProperties": true
    }
  }
}
```

### ERD Relationship Mockup

The JSON file is an aggregate, not a relational database. This diagram shows the logical ownership and references if these models are normalized later:

```mermaid
erDiagram
  WORKBENCH_CONFIG ||--|| GLOBAL_SETTINGS : contains
  WORKBENCH_CONFIG ||--o{ CONTEXT_GROUP : contains
  WORKBENCH_CONFIG ||--o{ LIBRARY_SCRIPT : contains
  WORKBENCH_CONFIG ||--o{ OPERATION_DEFINITION : contains
  WORKBENCH_CONFIG ||--o{ OPERATION_OVERRIDE : contains
  WORKBENCH_CONFIG ||--o{ CONTEXT_ENVIRONMENT_OVERRIDE : contains
  WORKBENCH_CONFIG ||--o{ PROJECT_PIPELINE : contains
  REPOSITORY_IDENTITY ||--o{ CONTEXT_GROUP_ASSIGNMENT : identifies
  CONTEXT_GROUP ||--o{ CONTEXT_GROUP_ASSIGNMENT : assigned_to
  REPOSITORY_IDENTITY ||--o{ OPERATION_OVERRIDE : scopes
  REPOSITORY_IDENTITY ||--o{ CONTEXT_ENVIRONMENT_OVERRIDE : scopes
  REPOSITORY_IDENTITY ||--o{ PROJECT_PIPELINE : owns
  OPERATION_DEFINITION ||--o{ OPERATION_PRESET : defines
  LIBRARY_SCRIPT o|--o{ OPERATION_DEFINITION : backs
  PROJECT_PIPELINE ||--|{ PIPELINE_STAGE : orders
  PIPELINE_STAGE ||--o{ PIPELINE_JOB : contains
  OPERATION_DEFINITION ||--o{ PIPELINE_JOB : referenced_by
```

- [ ] Keep live `WorkingContext` metadata, process handles, PTY output, pipeline execution results, and Docker daemon/container/image/log data out of this durable config schema. Persist run summaries only if run-history requirements are defined separately.

## 12. Frontend Componentization

- [ ] Break up oversized views while preserving the current behavior and mock-data boundary. Start with `DockerWorkspace.tsx` (container list/details, Compose projects, image list/pull dialog, and log viewer), `OperationsWorkspace.tsx` (operation list, inspector/argument form, and confirmation), and `App.tsx` (navigation/context management and active workspace routing). Extract focused components or hooks only where they own a clear UI/state responsibility.
- [ ] Review `SecondaryViews.tsx` and `ProjectCheckPipelineDesigner.tsx` for similarly large sections; keep pipeline stage/job editing distinct from run status presentation, and settings/library panels independently understandable.
- [ ] Keep types and reusable view helpers near their feature, maintain accessible labels and existing empty/loading/error states, and avoid introducing a new state-management library or broad component framework.
- [ ] After each extraction, run the existing frontend check/test commands and verify the corresponding view's interactions and responsive layout remain unchanged.

## 13. End-to-End Working App Milestone

Use the feature checklists above to deliver and validate a usable local-first app in vertical slices, rather than treating mock screens as completed functionality.

- [ ] Prioritize the core journey: first launch and configuration → discover/select a repository or worktree → discover/register an operation → run it in the correct context with streamed output → stop it and see its real result → restart the app and confirm user settings/operations persist.
- [ ] Complete the core journey through the Rust backend before expanding secondary features; replace simulated success and fixture-only state on this path with real results and explicit loading, empty, permission, and error states.
- [ ] Add a first-run experience for missing or invalid configuration, no discovered repositories, and unavailable required tools. Explain recovery steps and surface actionable errors; never silently reset configuration or claim an operation succeeded when it did not.
- [ ] Add an end-to-end verification checklist covering configuration persistence/migration, repository and worktree selection, operation success/failure/cancellation, concurrent PTY output isolation, cleanup on app exit, and pipeline success/failure/cancellation.
- [ ] Run the appropriate frontend and Rust checks, then build and manually smoke-test the Tauri app on supported macOS and Linux environments. Document any platform-specific prerequisites and known limitations.
- [ ] Keep Docker Engine integration a separately scoped optional milestone; the app's core repository/operation workflow must remain useful when Docker is absent or not integrated.
