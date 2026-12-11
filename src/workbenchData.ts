export type ContextGroupId = string

export type WorkingContext = {
  id: string
  repoName: string
  label: string
  branch: string
  path: string
  commonGitDir: string
  isWorktree: boolean
  groupId: ContextGroupId
  tags: string[]
}

export type ContextGroup = {
  id: ContextGroupId
  name: string
}

export type ScriptRuntime = "uv" | "bash" | "node"

export type LibraryScript = {
  id: string
  name: string
  relativePath: string
  runtime: ScriptRuntime
  description: string
  dependencies: string[]
}

export type OperationArgType = "text" | "number" | "boolean" | "select" | "path" | "dynamic"

export type OperationArgValue = string | number | boolean

export type OperationArg = {
  key: string
  label: string
  flag: string
  type: OperationArgType
  defaultValue: OperationArgValue
  description?: string
  options?: string[]
  providerName?: string
  placeholder?: string
}

export type OperationPreset = {
  id: string
  name: string
  values: Record<string, OperationArgValue>
}

export type OperationCategory = "Quality" | "Dev" | "Build" | "Containers" | "Maintenance"

/**
 * Denotes where an operation/script originates:
 * - `script-library`: Reusable script from the Script Library
 * - `discovered`: Auto-discovered from repository manifests (package.json, pyproject.toml, etc.)
 * - `local-project`: Local script file inside the project directory
 * - `ad-hoc`: Repo-registered ad hoc command (e.g. `npm run test`) or inline Python/Shell script
 */
export type OperationSource = "script-library" | "discovered" | "local-project" | "ad-hoc"

export type DiscoveryOrigin =
  | "package-json"
  | "pyproject-poe"
  | "pyproject-nox"
  | "pyproject-taskipy"
  | "makefile"
  | "justfile"

export type AdHocKind = "command" | "python" | "shell"

export type Operation = {
  id: string
  name: string
  category: OperationCategory
  description: string
  source: OperationSource
  // script-library fields
  scriptId?: string
  // discovered fields
  discoveredFrom?: DiscoveryOrigin
  discoveredConfigFile?: string
  discoveredTaskName?: string
  hidden?: boolean
  // local-project fields
  projectScriptPath?: string
  projectRuntime?: ScriptRuntime | "executable"
  // ad-hoc (command, python, shell) fields
  adHocKind?: AdHocKind
  adHocCommand?: string
  // Ownership: undefined means shared across all repos; set to repoName when scoped to a repo
  ownerRepo?: string
  mode: "one-shot" | "long-running"
  destructive?: boolean
  args: OperationArg[]
  presets: OperationPreset[]
}

export type RunStatus = "running" | "success" | "failed" | "stopped"

export type TerminalRun = {
  id: string
  operationId?: string
  title: string
  contextId: string
  contextLabel: string
  branch: string
  workingDir: string
  command: string
  startedAt: string
  status: RunStatus
  duration: string
  lines: string[]
}

export type GlobalSettings = {
  discoveryFolders: string[]
  scriptLibraryPath: string
  uvBinary: string
  scrollbackLines: number
  confirmModifyingOps: boolean
  autoExpandPtyOnRun: boolean
}

export const discoveryOriginLabels: Record<DiscoveryOrigin, string> = {
  "package-json": "package.json",
  "pyproject-poe": "pyproject (poe)",
  "pyproject-nox": "noxfile.py",
  "pyproject-taskipy": "pyproject (taskipy)",
  makefile: "Makefile",
  justfile: "justfile",
}

export const operationSourceLabels: Record<OperationSource, string> = {
  "script-library": "Script Library",
  discovered: "Auto-Discovered",
  "local-project": "Local Project Script",
  "ad-hoc": "Ad Hoc",
}

export const initialContextGroups: ContextGroup[] = [
  { id: "pinned", name: "Pinned" },
  { id: "workspace", name: "Workspace" },
]

export const initialWorkingContexts: WorkingContext[] = [
  {
    id: "dev-dock-main",
    repoName: "dev-dock",
    label: "dev-dock",
    branch: "main",
    path: "~/Code/dev-dock",
    commonGitDir: "~/Code/dev-dock/.git",
    isWorktree: false,
    groupId: "pinned",
    tags: ["tauri", "rust", "react"],
  },
  {
    id: "dev-dock-pty",
    repoName: "dev-dock",
    label: "dev-dock (pty)",
    branch: "feat/pty-runner",
    path: "~/Code/dev-dock-pty",
    commonGitDir: "~/Code/dev-dock/.git",
    isWorktree: true,
    groupId: "pinned",
    tags: ["worktree", "rust"],
  },
  {
    id: "api-service-main",
    repoName: "api-service",
    label: "api-service",
    branch: "main",
    path: "~/Code/api-service",
    commonGitDir: "~/Code/api-service/.git",
    isWorktree: false,
    groupId: "pinned",
    tags: ["python", "docker"],
  },
  {
    id: "web-client-dev",
    repoName: "web-client",
    label: "web-client",
    branch: "develop",
    path: "~/Code/web-client",
    commonGitDir: "~/Code/web-client/.git",
    isWorktree: false,
    groupId: "workspace",
    tags: ["vite", "typescript"],
  },
  {
    id: "web-client-auth",
    repoName: "web-client",
    label: "web-client (auth)",
    branch: "fix/auth-redirect",
    path: "~/Code/web-client-auth",
    commonGitDir: "~/Code/web-client/.git",
    isWorktree: true,
    groupId: "workspace",
    tags: ["worktree", "typescript"],
  },
  {
    id: "dotfiles-main",
    repoName: "dotfiles",
    label: "dotfiles",
    branch: "main",
    path: "~/Code/dotfiles",
    commonGitDir: "~/Code/dotfiles/.git",
    isWorktree: false,
    groupId: "workspace",
    tags: ["zsh", "config"],
  },
]

export const initialLibraryScripts: LibraryScript[] = [
  {
    id: "repo-verify",
    name: "repo_verify.py",
    relativePath: "quality/repo_verify.py",
    runtime: "uv",
    description:
      "Runs formatting, lint, type-check, and unit test suites across detected Rust/JS/Python toolchains.",
    dependencies: ["rich", "tomli"],
  },
  {
    id: "dev-runner",
    name: "dev_runner.py",
    relativePath: "dev/dev_runner.py",
    runtime: "uv",
    description:
      "Starts local development servers with environment overrides and clean process-group shutdown.",
    dependencies: ["psutil"],
  },
  {
    id: "container-smoke",
    name: "container_smoke.py",
    relativePath: "containers/container_smoke.py",
    runtime: "uv",
    description:
      "Launches a disposable container from a selected local Docker image against the target repo path.",
    dependencies: ["docker"],
  },
  {
    id: "release-bundle",
    name: "release_bundle.sh",
    relativePath: "build/release_bundle.sh",
    runtime: "bash",
    description:
      "Builds production artifacts with explicit target profile and output directory options.",
    dependencies: [],
  },
  {
    id: "worktree-prune",
    name: "worktree_prune.py",
    relativePath: "git/worktree_prune.py",
    runtime: "uv",
    description:
      "Audits stale Git worktrees and merged branches; supports dry-run inspection before cleanup.",
    dependencies: ["gitpython"],
  },
]

export const dynamicProviders: Record<string, string[]> = {
  "docker-images": [
    "node:22-alpine",
    "rust:1.86-bookworm",
    "python:3.13-slim",
    "ghcr.io/devdock/ci-runner:latest",
  ],
}

export const initialOperations: Operation[] = [
  {
    id: "op-verify",
    name: "Verify & Typecheck",
    category: "Quality",
    description: "Run format, lint, typecheck, and fast tests in the active working directory.",
    source: "script-library",
    scriptId: "repo-verify",
    mode: "one-shot",
    args: [
      {
        key: "scope",
        label: "Target Scope",
        flag: "--scope",
        type: "select",
        defaultValue: "all",
        options: ["all", "frontend", "rust", "changed-only"],
      },
      {
        key: "fix",
        label: "Auto-fix formatting & lint",
        flag: "--fix",
        type: "boolean",
        defaultValue: false,
      },
      {
        key: "jobs",
        label: "Parallel Jobs",
        flag: "--jobs",
        type: "number",
        defaultValue: 4,
      },
      {
        key: "filter",
        label: "Test Filter",
        flag: "--filter",
        type: "text",
        defaultValue: "",
        placeholder: "e.g. pty or auth",
      },
    ],
    presets: [
      {
        id: "preset-default",
        name: "Default",
        values: { scope: "all", fix: false, jobs: 4, filter: "" },
      },
      {
        id: "preset-ci",
        name: "CI Strict",
        values: { scope: "all", fix: false, jobs: 8, filter: "" },
      },
      {
        id: "preset-quick",
        name: "Changed Only + Fix",
        values: { scope: "changed-only", fix: true, jobs: 4, filter: "" },
      },
    ],
  },
  {
    id: "op-dev-server",
    name: "Dev Workbench Server",
    category: "Dev",
    description: "Launch long-running dev watcher/app process in a managed PTY until stopped.",
    source: "script-library",
    scriptId: "dev-runner",
    mode: "long-running",
    args: [
      {
        key: "mode",
        label: "Runner Mode",
        flag: "--mode",
        type: "select",
        defaultValue: "tauri-dev",
        options: ["tauri-dev", "vite-only", "watch-tests"],
      },
      {
        key: "port",
        label: "Dev Port",
        flag: "--port",
        type: "number",
        defaultValue: 1420,
      },
      {
        key: "verbose",
        label: "Verbose Logs",
        flag: "--verbose",
        type: "boolean",
        defaultValue: false,
      },
    ],
    presets: [
      {
        id: "preset-tauri",
        name: "Tauri Desktop",
        values: { mode: "tauri-dev", port: 1420, verbose: false },
      },
      {
        id: "preset-vite",
        name: "Frontend Only",
        values: { mode: "vite-only", port: 1420, verbose: true },
      },
    ],
  },
  {
    id: "op-discovered-pkg-build",
    name: "pkg: build",
    category: "Build",
    description: "Auto-discovered script from package.json (`tsc && vp build`).",
    source: "discovered",
    discoveredFrom: "package-json",
    discoveredConfigFile: "package.json",
    discoveredTaskName: "build",
    ownerRepo: "dev-dock",
    mode: "one-shot",
    args: [],
    presets: [],
  },
  {
    id: "op-discovered-pkg-preview",
    name: "pkg: preview",
    category: "Dev",
    description: "Auto-discovered script from package.json (`vp preview`).",
    source: "discovered",
    discoveredFrom: "package-json",
    discoveredConfigFile: "package.json",
    discoveredTaskName: "preview",
    hidden: true,
    ownerRepo: "dev-dock",
    mode: "long-running",
    args: [],
    presets: [],
  },
  {
    id: "op-discovered-poe-test",
    name: "poe: test-unit",
    category: "Quality",
    description: "Auto-discovered Poe the Poet task from pyproject.toml (`[tool.poe.tasks]`).",
    source: "discovered",
    discoveredFrom: "pyproject-poe",
    discoveredConfigFile: "pyproject.toml",
    discoveredTaskName: "test-unit",
    ownerRepo: "api-service",
    mode: "one-shot",
    args: [],
    presets: [],
  },
  {
    id: "op-discovered-nox-lint",
    name: "nox: lint",
    category: "Quality",
    description: "Auto-discovered Nox session from noxfile.py.",
    source: "discovered",
    discoveredFrom: "pyproject-nox",
    discoveredConfigFile: "noxfile.py",
    discoveredTaskName: "lint",
    ownerRepo: "api-service",
    mode: "one-shot",
    args: [],
    presets: [],
  },
  {
    id: "op-devdock-cargo-check",
    name: "Rust Backend Check",
    category: "Quality",
    description: "Local project script checking the Tauri Rust crate with clippy.",
    source: "local-project",
    projectScriptPath: "./scripts/check_rust.sh",
    projectRuntime: "bash",
    ownerRepo: "dev-dock",
    mode: "one-shot",
    args: [
      {
        key: "allTargets",
        label: "Check all targets",
        flag: "--all-targets",
        type: "boolean",
        defaultValue: true,
      },
    ],
    presets: [
      {
        id: "preset-rust-default",
        name: "Default",
        values: { allTargets: true },
      },
    ],
  },
  {
    id: "op-devdock-npm-test",
    name: "Run Test Suite",
    category: "Quality",
    description: "Auto-discovered script from package.json (`vp test`).",
    source: "discovered",
    discoveredFrom: "package-json",
    discoveredConfigFile: "package.json",
    discoveredTaskName: "test",
    ownerRepo: "dev-dock",
    mode: "one-shot",
    args: [],
    presets: [],
  },
  {
    id: "op-devdock-env-probe",
    name: "Inspect Toolchain Versions",
    category: "Maintenance",
    description: "Ad hoc Python snippet printing active Node, Vite+, and Rust toolchain versions.",
    source: "ad-hoc",
    adHocKind: "python",
    adHocCommand:
      'import shutil\nfor tool in ("rustc", "cargo", "node", "uv"):\n    print(f"{tool}:", shutil.which(tool) or "missing")',
    ownerRepo: "dev-dock",
    mode: "one-shot",
    args: [],
    presets: [],
  },
  {
    id: "op-container-smoke",
    name: "Container Smoke Test",
    category: "Containers",
    description:
      "Mount the active repository read-only inside a selected local Docker image and run smoke checks.",
    source: "script-library",
    scriptId: "container-smoke",
    mode: "one-shot",
    args: [
      {
        key: "image",
        label: "Docker Image",
        flag: "--image",
        type: "dynamic",
        providerName: "docker-images",
        defaultValue: "rust:1.86-bookworm",
        description: "Queried dynamically from local Docker daemon.",
      },
      {
        key: "command",
        label: "Entry Command",
        flag: "--cmd",
        type: "text",
        defaultValue: "cargo check --locked",
      },
      {
        key: "network",
        label: "Disable Network",
        flag: "--no-network",
        type: "boolean",
        defaultValue: true,
      },
    ],
    presets: [
      {
        id: "preset-rust",
        name: "Rust Offline Check",
        values: {
          image: "rust:1.86-bookworm",
          command: "cargo check --locked",
          network: true,
        },
      },
      {
        id: "preset-node",
        name: "Node Build",
        values: {
          image: "node:22-alpine",
          command: "npm run build",
          network: true,
        },
      },
    ],
  },
  {
    id: "op-release-build",
    name: "Build Release Artifact",
    category: "Build",
    description: "Compile release frontend + native binary into an output directory.",
    source: "script-library",
    scriptId: "release-bundle",
    mode: "one-shot",
    args: [
      {
        key: "profile",
        label: "Build Profile",
        flag: "--profile",
        type: "select",
        defaultValue: "release",
        options: ["release", "debug"],
      },
      {
        key: "outDir",
        label: "Artifact Directory",
        flag: "--out-dir",
        type: "path",
        defaultValue: "./dist-artifacts",
      },
    ],
    presets: [
      {
        id: "preset-release",
        name: "Standard Release",
        values: { profile: "release", outDir: "./dist-artifacts" },
      },
    ],
  },
  {
    id: "op-worktree-prune",
    name: "Prune Merged Worktrees",
    category: "Maintenance",
    description: "Inspect or remove merged Git worktrees sharing the repository common git dir.",
    source: "script-library",
    scriptId: "worktree-prune",
    mode: "one-shot",
    destructive: true,
    args: [
      {
        key: "dryRun",
        label: "Dry Run (preview only)",
        flag: "--dry-run",
        type: "boolean",
        defaultValue: true,
      },
      {
        key: "olderThanDays",
        label: "Merged Older Than (days)",
        flag: "--days",
        type: "number",
        defaultValue: 14,
      },
    ],
    presets: [
      {
        id: "preset-dry",
        name: "Safe Preview",
        values: { dryRun: true, olderThanDays: 14 },
      },
    ],
  },
]

export const initialRuns: TerminalRun[] = [
  {
    id: "run-1",
    operationId: "op-dev-server",
    title: "Dev Workbench Server",
    contextId: "dev-dock-main",
    contextLabel: "dev-dock",
    branch: "main",
    workingDir: "~/Code/dev-dock",
    command: "uv run ~/.config/devdock/scripts/dev/dev_runner.py --mode tauri-dev --port 1420",
    startedAt: new Date(Date.now() - 102_000).toISOString(),
    status: "running",
    duration: "01:42",
    lines: [
      "$ uv run ~/.config/devdock/scripts/dev/dev_runner.py --mode tauri-dev --port 1420",
      "[devdock] cwd: /Users/samueleary/Code/dev-dock (branch: main)",
      "  VITE+ v1.10.0  ready in 148 ms",
      "  ➜  Local:   http://localhost:1420/",
      "  Info Watching /Users/samueleary/Code/dev-dock/src-tauri for changes...",
      "  Running DevDock desktop shell (pid 48219)",
    ],
  },
  {
    id: "run-2",
    operationId: "op-verify",
    title: "Verify & Typecheck",
    contextId: "dev-dock-pty",
    contextLabel: "dev-dock (pty)",
    branch: "feat/pty-runner",
    workingDir: "~/Code/dev-dock-pty",
    command: "uv run ~/.config/devdock/scripts/quality/repo_verify.py --scope all --jobs 4",
    startedAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    status: "success",
    duration: "2.4s",
    lines: [
      "$ uv run ~/.config/devdock/scripts/quality/repo_verify.py --scope all --jobs 4",
      "[devdock] cwd: /Users/samueleary/Code/dev-dock-pty (worktree: feat/pty-runner)",
      "✓ tsc --noEmit (0 errors)",
      "✓ oxlint (0 warnings, 0 errors)",
      "✓ cargo check (dev-dock v0.1.0)",
      "Done in 2.41s — exit code 0",
    ],
  },
]

export const initialGlobalSettings: GlobalSettings = {
  discoveryFolders: ["~/Code", "~/Work/platform"],
  scriptLibraryPath: "~/.config/devdock/scripts",
  uvBinary: "uv",
  scrollbackLines: 5000,
  confirmModifyingOps: true,
  autoExpandPtyOnRun: true,
}
