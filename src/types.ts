type ContextGroupId = string

export type WorkingContext = {
  id: string
  repoName: string
  label: string
  branch: string
  path: string
  commonGitDir: string
  isWorktree: boolean
  repoTypes: string[]
  fileTypes: Record<string, number>
  groupId: ContextGroupId
  tags: string[]
  trusted: boolean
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
  args: OperationArg[]
}

type OperationArgType = "text" | "number" | "boolean" | "select" | "path" | "dynamic"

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

type OperationPreset = {
  id: string
  name: string
  values: Record<string, OperationArgValue>
}

export type OperationCategory = "Quality" | "Dev" | "Build" | "Containers" | "Maintenance"

export type OperationSource = "script-library" | "discovered" | "local-project" | "ad-hoc"

export type DiscoveryOrigin =
  | "package-json"
  | "pyproject-poe"
  | "pyproject-nox"
  | "pyproject-taskipy"
  | "makefile"
  | "justfile"
  | "shell-script"

export type AdHocKind = "command" | "python" | "shell"

export type Operation = {
  id: string
  name: string
  category: OperationCategory
  description: string
  source: OperationSource
  scriptId?: string
  discoveredFrom?: DiscoveryOrigin
  discoveredConfigFile?: string
  discoveredTaskName?: string
  hidden?: boolean
  projectScriptPath?: string
  projectRuntime?: ScriptRuntime | "executable"
  adHocKind?: AdHocKind
  adHocCommand?: string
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
  clearCount: number
}

export type ProcessEvent =
  | { kind: "started" }
  | { kind: "output"; data: string }
  | { kind: "completed"; exitCode: number }
  | { kind: "stopped" }
  | { kind: "error"; message: string }

type RecentRunStatus =
  | { status: "running" }
  | { status: "success"; exitCode: number }
  | { status: "failed"; message: string }
  | { status: "stopped" }

export type RecentRun = {
  runId: string
  contextId: string
  operationId: string
  pid?: number
  status: RecentRunStatus
  startedAt: string
  title: string
  contextLabel: string
  branch: string
  workingDir: string
  command: string
}

export type GlobalSettings = {
  discoveryFolders: string[]
  scriptLibraryPath: string
  uvBinary: string
  scrollbackLines: number
  confirmModifyingOps: boolean
  autoExpandPtyOnRun: boolean
}

export type DiscoveredRepository = {
  path: string
  name: string
  branch: string
  commonGitDir: string
  isWorktree: boolean
  repoTypes: string[]
  fileTypes: Record<string, number>
}

export type RepositoryGitMetadata = {
  branch: string
  commonGitDir: string
  isWorktree: boolean
}

export type RepositoryDetails = {
  repoTypes: string[]
  fileTypes: Record<string, number>
}

export type DiscoveredScript = {
  id: string
  origin: DiscoveryOrigin
  taskName: string
  description: string
  commandPreview: string
  configFile: string
  repository: string
}

export type WorkbenchConfig = {
  version: number
  globalSettings: GlobalSettings
  groups: ContextGroup[]
  contextAssignments: Record<string, string>
  trustedContextIds: string[]
  contextOrder: string[]
  operations: Operation[]
  operationPresets: unknown[]
  contextEnvOverrides: unknown[]
  libraryScripts: LibraryScript[]
}
