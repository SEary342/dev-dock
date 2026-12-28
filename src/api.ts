import { Channel, invoke } from "@tauri-apps/api/core"
import type {
  ContextGroup,
  DiscoveredRepository,
  DiscoveredScript,
  GlobalSettings,
  LibraryScript,
  Operation,
  OperationArgValue,
  PipelineEvent,
  PipelineRun,
  ProcessEvent,
  ProjectPipeline,
  RecentRun,
  RepositoryDetails,
  RepositoryGitMetadata,
  WorkingContext,
  WorkbenchConfig,
} from "./types"

export const loadWorkbenchConfig = () => invoke<WorkbenchConfig>("load_workbench_config")

export const getAppVersion = () => invoke<string>("get_app_version")

export const saveGlobalSettings = (settings: GlobalSettings) =>
  invoke<WorkbenchConfig>("save_global_settings", { settings })

export const createGroup = (name: string) => invoke<ContextGroup>("create_group", { name })

export const renameGroup = (groupId: string, name: string) =>
  invoke<WorkbenchConfig>("rename_group", { groupId, name })

export const deleteGroup = (groupId: string) => invoke<WorkbenchConfig>("delete_group", { groupId })

export const assignContextGroup = (contextId: string, groupId: string) =>
  invoke<WorkbenchConfig>("assign_context_group", { contextId, groupId })

export const reorderGroups = (groupIds: string[]) =>
  invoke<WorkbenchConfig>("reorder_groups", { groupIds })

export const reorderContexts = (contextIds: string[]) =>
  invoke<WorkbenchConfig>("reorder_contexts", { contextIds })

export const setContextTrusted = (contextId: string, trusted: boolean) =>
  invoke<WorkbenchConfig>("set_context_trusted", { contextId, trusted })

export const registerOperation = (operation: Operation) =>
  invoke<WorkbenchConfig>("register_operation", { operation })

export const removeOperation = (operationId: string) =>
  invoke<WorkbenchConfig>("remove_operation", { operationId })

export const listLibraryScripts = (scriptLibraryPath: string) =>
  invoke<LibraryScript[]>("list_library_scripts", { scriptLibraryPath })

export const createLibraryScript = (script: LibraryScript) =>
  invoke<LibraryScript>("create_library_script", { script })

export const validateOperation = (operation: Operation, contextPath: string) =>
  invoke<void>("validate_operation", { operation, contextPath })

export const resolveProviderChoices = (providerName: string, contextId: string) =>
  invoke<string[]>("resolve_provider_choices", { providerName, contextId })

export const discoverRepositories = async (
  discoveryFolders: string[],
): Promise<DiscoveredRepository[]> =>
  (
    await Promise.all(
      discoveryFolders.map((root) =>
        invoke<DiscoveredRepository[]>("discover_repositories", { root }),
      ),
    )
  ).flat()

export const loadCachedRepositories = (discoveryFolders: string[]) =>
  invoke<DiscoveredRepository[]>("load_cached_repositories", { roots: discoveryFolders })

export const inspectRepositoryDetails = (path: string) =>
  invoke<RepositoryDetails>("inspect_repository_details", { path })

export const refreshRepositoryGit = (path: string) =>
  invoke<RepositoryGitMetadata>("refresh_repository_git", { path })

export const discoverLocalScripts = (repo: WorkingContext) =>
  invoke<DiscoveredScript[]>("discover_local_scripts", {
    repo: {
      path: repo.path,
      name: repo.repoName,
      branch: repo.branch,
      commonGitDir: repo.commonGitDir,
      isWorktree: repo.isWorktree,
      repoTypes: repo.repoTypes,
      fileTypes: repo.fileTypes,
    },
  })

export const openRepositoryInVSCode = (path: string) =>
  invoke<void>("open_repository_in_vscode", { path })

export const revealInFileManager = (path: string, createIfMissing = true) =>
  invoke<void>("reveal_in_file_manager", { path, createIfMissing })

export const startRun = (
  runId: string,
  contextId: string,
  operation: Operation,
  values: Record<string, OperationArgValue>,
  pty: boolean,
  startedAt: string,
  contextLabel: string,
  branch: string,
  command: string,
  onEvent: (event: ProcessEvent) => void,
) => {
  const channel = new Channel<ProcessEvent>()
  channel.onmessage = onEvent
  return invoke<void>("start_run", {
    request: {
      runId,
      contextId,
      operation,
      values,
      pty,
      startedAt,
      contextLabel,
      branch,
      command,
    },
    onEvent: channel,
  })
}

export const resizePty = (runId: string, cols: number, rows: number) =>
  invoke<void>("resize_pty", { runId, cols, rows })

export const stopRun = (runId: string) => invoke<void>("stop_run", { runId })

export const listRecentRuns = () => invoke<RecentRun[]>("list_recent_runs")

export const loadPipeline = (repositoryId: string) =>
  invoke<ProjectPipeline | null>("load_pipeline", { repositoryId })

export const savePipeline = (pipeline: ProjectPipeline) =>
  invoke<ProjectPipeline>("save_pipeline", { pipeline })

export const startPipelineRun = (
  runId: string,
  pipeline: ProjectPipeline,
  context: WorkingContext,
  operations: Operation[],
  onEvent: (event: PipelineEvent) => void,
) => {
  const channel = new Channel<PipelineEvent>()
  channel.onmessage = onEvent
  return invoke<PipelineRun>("start_pipeline_run", {
    request: {
      runId,
      pipeline,
      context: {
        id: context.id,
        repoName: context.repoName,
        label: context.label,
        branch: context.branch,
        path: context.path,
        commonGitDir: context.commonGitDir,
      },
      operations,
    },
    onEvent: channel,
  })
}

export const cancelPipelineRun = (runId: string) =>
  invoke<void>("cancel_pipeline_run", { runId })

export const listPipelineRuns = (repositoryId?: string) =>
  invoke<PipelineRun[]>("list_pipeline_runs", { repositoryId: repositoryId ?? null })

export const mapDiscoveredRepositories = (
  discovered: DiscoveredRepository[],
  contextAssignments: Record<string, string>,
  trustedContextIds: string[],
): WorkingContext[] => {
  const uniqueRepositories = [...new Map(discovered.map((repo) => [repo.path, repo])).values()]

  return uniqueRepositories.map((repo) => ({
    id: repo.path,
    repoName: repo.name,
    label: repo.name,
    branch: repo.branch,
    path: repo.path,
    commonGitDir: repo.commonGitDir,
    isWorktree: repo.isWorktree,
    repoTypes: repo.repoTypes,
    fileTypes: repo.fileTypes,
    groupId: contextAssignments[repo.path] ?? "",
    tags: repo.repoTypes.map((repoType) => repoType.toLowerCase()),
    trusted: trustedContextIds.includes(repo.path),
  }))
}

export const mapDiscoveredScripts = (scripts: DiscoveredScript[]): Operation[] =>
  scripts.map((script) => ({
    id: script.id,
    name: script.taskName,
    category:
      script.origin === "package-json"
        ? script.taskName.match(/build|release|bundle/i)
          ? "Build"
          : script.taskName.match(/dev|serve|start|watch/i)
            ? "Dev"
            : "Quality"
        : script.origin === "makefile" ||
            script.origin === "justfile" ||
            script.origin === "shell-script"
          ? "Dev"
          : "Quality",
    description: script.description,
    source: "discovered",
    discoveredFrom: script.origin,
    discoveredConfigFile: script.configFile,
    discoveredTaskName: script.taskName,
    ownerRepo: script.repository,
    mode: "one-shot",
    args: [],
    presets: [],
  }))
