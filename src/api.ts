import { invoke } from "@tauri-apps/api/core"
import type {
  ContextGroup,
  DiscoveredRepository,
  DiscoveredScript,
  GlobalSettings,
  LibraryScript,
  Operation,
  RepositoryGitMetadata,
  WorkingContext,
  WorkbenchConfig,
} from "./types"

export const loadWorkbenchConfig = () => invoke<WorkbenchConfig>("load_workbench_config")

export const saveGlobalSettings = (settings: GlobalSettings) =>
  invoke<WorkbenchConfig>("save_global_settings", { settings })

export const createGroup = (name: string) =>
  invoke<ContextGroup>("create_group", { name })

export const renameGroup = (groupId: string, name: string) =>
  invoke<WorkbenchConfig>("rename_group", { groupId, name })

export const deleteGroup = (groupId: string) =>
  invoke<WorkbenchConfig>("delete_group", { groupId })

export const assignContextGroup = (contextId: string, groupId: string) =>
  invoke<WorkbenchConfig>("assign_context_group", { contextId, groupId })

export const registerOperation = (operation: Operation) =>
  invoke<WorkbenchConfig>("register_operation", { operation })

export const removeOperation = (operationId: string) =>
  invoke<WorkbenchConfig>("remove_operation", { operationId })

export const registerLibraryScript = (script: LibraryScript) =>
  invoke<WorkbenchConfig>("register_library_script", { script })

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

export const mapDiscoveredRepositories = (
  discovered: DiscoveredRepository[],
  contextAssignments: Record<string, string>,
  fallbackGroupId: string,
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
    groupId: contextAssignments[repo.path] ?? fallbackGroupId,
    tags: repo.repoTypes.map((repoType) => repoType.toLowerCase()),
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
        : script.origin === "makefile" || script.origin === "justfile"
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
