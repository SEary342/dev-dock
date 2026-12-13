import { useEffect, useMemo, useRef, useState } from "react"
import { Box } from "@mui/material"
import { invoke } from "@tauri-apps/api/core"
import {
  clearRun,
  completeAdHocRun,
  completeOperationRun,
  createAdHocRun,
  createOperationRun,
  filterContexts,
  moveContextToGroup as moveContextToGroupInList,
  removeOperation,
  removeRun,
  stopRun,
  toggleOperationHidden,
} from "./appLogic"
import {
  AppOverlays,
  AppSidebar,
  ContextBar,
  PrimaryWorkspace,
  type ActiveArea,
  type ProjectTab,
} from "./components/AppShell"
import {
  initialDevDockCheckPipeline,
  type CheckPipelineStage,
} from "./components/ProjectCheckPipelineDesigner"
import type {
  ContextGroup,
  DiscoveredRepository,
  GlobalSettings,
  LibraryScript,
  Operation,
  OperationArgValue,
  RepositoryGitMetadata,
  TerminalRun,
  WorkingContext,
  WorkbenchConfig,
} from "./types"

const defaultGroups: ContextGroup[] = [
  { id: "pinned", name: "Pinned" },
  { id: "workspace", name: "Workspace" },
]

const defaultGlobalSettings: GlobalSettings = {
  discoveryFolders: ["~/Code"],
  scriptLibraryPath: "~/.config/devdock/scripts",
  uvBinary: "uv",
  scrollbackLines: 5000,
  confirmModifyingOps: true,
  autoExpandPtyOnRun: true,
}

const emptyWorkingContext: WorkingContext = {
  id: "",
  repoName: "No repository",
  label: "No repositories discovered",
  branch: "",
  path: "",
  commonGitDir: "",
  isWorktree: false,
  repoTypes: [],
  fileTypes: {},
  groupId: "",
  tags: [],
}

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [searchValue, setSearchValue] = useState("")
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [groups, setGroups] = useState<ContextGroup[]>(defaultGroups)
  const [contexts, setContexts] = useState<WorkingContext[]>([])
  const [activeContextId, setActiveContextId] = useState("")
  const [refreshingRepositories, setRefreshingRepositories] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    pinned: true,
    workspace: true,
  })
  const [groupDialog, setGroupDialog] = useState<
    { mode: "create" } | { mode: "rename"; group: ContextGroup } | null
  >(null)
  const [groupNameInput, setGroupNameInput] = useState("")
  const [groupMenu, setGroupMenu] = useState<{
    anchorEl: HTMLElement
    group: ContextGroup
  } | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    anchorEl: HTMLElement
    context: WorkingContext
  } | null>(null)
  const [openEditorError, setOpenEditorError] = useState<string | null>(null)

  const [activeArea, setActiveArea] = useState<ActiveArea>("project")
  const [projectTab, setProjectTab] = useState<ProjectTab>("operations")

  const [operations, setOperations] = useState<Operation[]>([])
  const [checkPipelines, setCheckPipelines] = useState<Record<string, CheckPipelineStage[]>>({
    "dev-dock": initialDevDockCheckPipeline,
  })
  const [registerDialogOpen, setRegisterDialogOpen] = useState(false)
  const [scripts, setScripts] = useState<LibraryScript[]>([])
  const [selectedScriptId, setSelectedScriptId] = useState("")
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>(defaultGlobalSettings)

  const [runs, setRuns] = useState<TerminalRun[]>([])
  const [activeRunId, setActiveRunId] = useState("")
  const [ptyOpen, setPtyOpen] = useState(false)

  const activeContext =
    contexts.find((context) => context.id === activeContextId) ?? contexts[0] ?? emptyWorkingContext
  const activeCheckPipeline = checkPipelines[activeContext.repoName] ?? []

  const filteredContexts = useMemo(
    () => filterContexts(contexts, searchValue),
    [contexts, searchValue],
  )

  const runningCount = runs.filter((run) => run.status === "running").length

  const discoverRepositories = async (
    discoveryFolders: string[],
    contextAssignments: Record<string, string>,
    fallbackGroupId: string,
  ) => {
    const discovered = (
      await Promise.all(
        discoveryFolders.map((root) =>
          invoke<DiscoveredRepository[]>("discover_repositories", { root }),
        ),
      )
    ).flat()
    const uniqueRepositories = [...new Map(discovered.map((repo) => [repo.path, repo])).values()]

    return uniqueRepositories.map<WorkingContext>((repo) => ({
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

  useEffect(() => {
    let active = true

    const loadWorkbench = async () => {
      try {
        const config = await invoke<WorkbenchConfig>("load_workbench_config")
        if (!active) return

        setGlobalSettings(config.globalSettings)
        setGroups(config.groups.length > 0 ? config.groups : defaultGroups)
        if (config.operations.length > 0) setOperations(config.operations)
        if (config.libraryScripts.length > 0) {
          setScripts(config.libraryScripts)
          setSelectedScriptId(config.libraryScripts[0].id)
        }

        const discoveredContexts = await discoverRepositories(
          config.globalSettings.discoveryFolders,
          config.contextAssignments,
          config.groups[0]?.id ?? defaultGroups[0].id,
        )
        if (!active) return

        setContexts(discoveredContexts)
        setActiveContextId(discoveredContexts[0]?.id ?? "")
      } catch (error) {
        if (!active) return
        const details = error instanceof Error ? error.message : String(error)
        setOpenEditorError(`Could not load DevDock configuration: ${details}`)
      }
    }

    void loadWorkbench()
    return () => {
      active = false
    }
  }, [])

  const reportBackendError = (action: string, error: unknown) => {
    const details = error instanceof Error ? error.message : String(error)
    setOpenEditorError(`Could not ${action}: ${details}`)
  }

  const refreshRepositories = async () => {
    setRefreshingRepositories(true)
    try {
      const contextAssignments = Object.fromEntries(
        contexts.map((context) => [context.id, context.groupId]),
      )
      const discoveredContexts = await discoverRepositories(
        globalSettings.discoveryFolders,
        contextAssignments,
        groups[0]?.id ?? defaultGroups[0].id,
      )
      setContexts(discoveredContexts)
      setActiveContextId((current) =>
        discoveredContexts.some((context) => context.id === current)
          ? current
          : (discoveredContexts[0]?.id ?? ""),
      )
    } catch (error) {
      reportBackendError("refresh repository discovery", error)
    } finally {
      setRefreshingRepositories(false)
    }
  }

  const updateGlobalSettings = (settings: GlobalSettings) => {
    setGlobalSettings(settings)
    void invoke("save_global_settings", { settings }).catch((error) =>
      reportBackendError("save global settings", error),
    )
  }

  const selectContext = (contextId: string) => {
    const selectedContext = contexts.find((context) => context.id === contextId)
    setActiveContextId(contextId)
    setActiveArea("project")

    if (!selectedContext) return

    void invoke<RepositoryGitMetadata>("refresh_repository_git", {
      path: selectedContext.path,
    })
      .then((metadata) =>
        setContexts((previous) =>
          previous.map((context) =>
            context.id === contextId ? { ...context, ...metadata } : context,
          ),
        ),
      )
      .catch((error) => reportBackendError("refresh repository Git metadata", error))
  }

  const openContextInVSCode = async (context: WorkingContext) => {
    try {
      await invoke("open_repository_in_vscode", { path: context.path })
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error)
      setOpenEditorError(`Could not open ${context.label} in VS Code: ${details}`)
    }
  }

  const moveContextToGroup = (contextId: string, groupId: string) => {
    void invoke("assign_context_group", { contextId, groupId })
      .then(() => {
        setContexts((previous) => moveContextToGroupInList(previous, contextId, groupId))
        setExpandedGroups((previous) => ({ ...previous, [groupId]: true }))
        setContextMenu(null)
      })
      .catch((error) => reportBackendError("assign repository group", error))
  }

  const openCreateGroupDialog = () => {
    setGroupNameInput("")
    setGroupDialog({ mode: "create" })
  }

  const openRenameGroupDialog = (group: ContextGroup) => {
    setGroupNameInput(group.name)
    setGroupDialog({ mode: "rename", group })
    setGroupMenu(null)
  }

  const saveGroupDialog = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = groupNameInput.trim()
    if (!trimmed || !groupDialog) return
    try {
      if (groupDialog.mode === "create") {
        const created = await invoke<ContextGroup>("create_group", { name: trimmed })
        setGroups((previous) => [...previous, created])
        setExpandedGroups((previous) => ({ ...previous, [created.id]: true }))
      } else {
        await invoke("rename_group", { groupId: groupDialog.group.id, name: trimmed })
        setGroups((previous) =>
          previous.map((group) =>
            group.id === groupDialog.group.id ? { ...group, name: trimmed } : group,
          ),
        )
      }
      setGroupDialog(null)
    } catch (error) {
      reportBackendError("save repository group", error)
    }
  }

  const deleteGroup = (groupId: string) => {
    if (groups.length <= 1) return
    const fallbackGroup = groups.find((group) => group.id !== groupId)
    if (!fallbackGroup) return
    void invoke("delete_group", { groupId })
      .then(() => {
        setContexts((previous) =>
          previous.map((context) =>
            context.groupId === groupId ? { ...context, groupId: fallbackGroup.id } : context,
          ),
        )
        setGroups((previous) => previous.filter((group) => group.id !== groupId))
        setGroupMenu(null)
      })
      .catch((error) => reportBackendError("delete repository group", error))
  }

  const handleRegisterOperation = (operation: Operation) => {
    void invoke("register_operation", { operation })
      .then(() => setOperations((previous) => [operation, ...previous]))
      .catch((error) => reportBackendError("register operation", error))
  }

  const handleRemoveOperation = (operationId: string) => {
    void invoke("remove_operation", { operationId })
      .then(() => setOperations((previous) => removeOperation(previous, operationId)))
      .catch((error) => reportBackendError("remove operation", error))
  }

  const handleToggleOperationHidden = (operationId: string) => {
    const operation = operations.find((item) => item.id === operationId)
    if (!operation) return
    const updated = toggleOperationHidden([operation], operationId)[0]
    void invoke("register_operation", { operation: updated })
      .then(() => setOperations((previous) => toggleOperationHidden(previous, operationId)))
      .catch((error) => reportBackendError("update operation", error))
  }

  const handleRunOperation = (
    operation: Operation,
    _values: Record<string, OperationArgValue>,
    command: string,
  ) => {
    const newId = `run-${Date.now()}`
    const newRun = createOperationRun(
      operation,
      activeContext,
      command,
      newId,
      new Date().toISOString(),
    )

    setRuns((previous) => [newRun, ...previous])
    setActiveRunId(newId)
    if (globalSettings.autoExpandPtyOnRun) setPtyOpen(true)

    if (operation.mode === "one-shot") {
      window.setTimeout(() => {
        setRuns((previous) =>
          completeOperationRun(previous, newId, operation.name, activeContext.label),
        )
      }, 900)
    }
  }

  const handleRunAdHoc = (rawCommand: string) => {
    const newId = `run-${Date.now()}`
    const newRun = createAdHocRun(rawCommand, activeContext, newId, new Date().toISOString())
    setRuns((previous) => [newRun, ...previous])
    setActiveRunId(newId)
    setPtyOpen(true)

    window.setTimeout(() => {
      setRuns((previous) => completeAdHocRun(previous, newId))
    }, 600)
  }

  const handleStopRun = (runId: string) => {
    setRuns((previous) => stopRun(previous, runId))
  }

  const handleClearRun = (runId: string) => {
    setRuns((previous) => clearRun(previous, runId))
  }

  const handleCloseRun = (runId: string) => {
    setRuns((previous) => {
      const next = removeRun(previous, runId)
      if (activeRunId === runId) setActiveRunId(next[0]?.id ?? "")
      return next
    })
  }

  const registerInContext = (context: WorkingContext) => {
    setActiveContextId(context.id)
    setActiveArea("project")
    setProjectTab("operations")
    setRegisterDialogOpen(true)
    setContextMenu(null)
  }

  return (
    <Box
      sx={{
        display: "flex",
        height: "100vh",
        width: "100vw",
        overflow: "hidden",
        bgcolor: "background.default",
      }}
    >
      <AppSidebar
        open={sidebarOpen}
        searchValue={searchValue}
        searchInputRef={searchInputRef}
        groups={groups}
        contexts={contexts}
        filteredContexts={filteredContexts}
        expandedGroups={expandedGroups}
        activeArea={activeArea}
        activeContext={activeContext}
        runs={runs}
        scripts={scripts}
        onToggleOpen={() => setSidebarOpen((previous) => !previous)}
        onRefreshRepositories={() => void refreshRepositories()}
        refreshingRepositories={refreshingRepositories}
        onSearchChange={setSearchValue}
        onCreateGroup={openCreateGroupDialog}
        onToggleGroup={(groupId) =>
          setExpandedGroups((previous) => ({
            ...previous,
            [groupId]: !previous[groupId],
          }))
        }
        onOpenGroupMenu={(anchorEl, group) => setGroupMenu({ anchorEl, group })}
        onSelectContext={selectContext}
        onOpenContext={(context) => void openContextInVSCode(context)}
        onOpenContextMenu={(anchorEl, context) => setContextMenu({ anchorEl, context })}
        onSetActiveArea={setActiveArea}
      />

      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <ContextBar
          activeArea={activeArea}
          activeContext={activeContext}
          projectTab={projectTab}
          ptyOpen={ptyOpen}
          runningCount={runningCount}
          scriptLibraryPath={globalSettings.scriptLibraryPath}
          onOpenContext={(context) => void openContextInVSCode(context)}
          onProjectTabChange={setProjectTab}
          onTogglePty={() => setPtyOpen((previous) => !previous)}
          onSetActiveArea={setActiveArea}
        />

        <PrimaryWorkspace
          activeArea={activeArea}
          projectTab={projectTab}
          activeContext={activeContext}
          groups={groups}
          operations={operations}
          scripts={scripts}
          scriptLibraryPath={globalSettings.scriptLibraryPath}
          uvBinary={globalSettings.uvBinary}
          confirmModifyingOps={globalSettings.confirmModifyingOps}
          runs={runs}
          activeCheckPipeline={activeCheckPipeline}
          selectedScriptId={selectedScriptId}
          globalSettings={globalSettings}
          ptyOpen={ptyOpen}
          activeRunId={activeRunId}
          onRunOperation={handleRunOperation}
          onStopRun={handleStopRun}
          onClearRun={handleClearRun}
          onCloseRun={handleCloseRun}
          onInspectScript={(scriptId) => {
            setSelectedScriptId(scriptId)
            setActiveArea("scripts")
          }}
          onOpenRegisterDialog={() => setRegisterDialogOpen(true)}
          onRemoveOperation={handleRemoveOperation}
          onToggleHidden={handleToggleOperationHidden}
          onChangeGroup={moveContextToGroup}
          onChangePipeline={(stages) =>
            setCheckPipelines((previous) => ({
              ...previous,
              [activeContext.repoName]: stages,
            }))
          }
          onSelectScript={setSelectedScriptId}
          onAddScript={(created) => {
            void invoke("register_library_script", { script: created })
              .then(() => setScripts((previous) => [created, ...previous]))
              .catch((error) => reportBackendError("register script", error))
          }}
          onOpenGlobalSettings={() => setActiveArea("app-settings")}
          onUpdateGlobalSettings={updateGlobalSettings}
          onGlobalSettingsError={(error) => reportBackendError("open discovery folder picker", error)}
          onTogglePty={() => setPtyOpen((previous) => !previous)}
          onSelectRun={setActiveRunId}
          onRunAdHoc={handleRunAdHoc}
        />
      </Box>

      <AppOverlays
        openEditorError={openEditorError}
        groupMenu={groupMenu}
        contextMenu={contextMenu}
        groups={groups}
        groupDialog={groupDialog}
        groupNameInput={groupNameInput}
        registerDialogOpen={registerDialogOpen}
        activeContext={activeContext}
        scripts={scripts}
        scriptLibraryPath={globalSettings.scriptLibraryPath}
        onCloseEditorError={() => setOpenEditorError(null)}
        onCloseGroupMenu={() => setGroupMenu(null)}
        onRenameGroup={openRenameGroupDialog}
        onDeleteGroup={deleteGroup}
        onCloseContextMenu={() => setContextMenu(null)}
        onRegisterInContext={registerInContext}
        onMoveContext={moveContextToGroup}
        onCloseGroupDialog={() => setGroupDialog(null)}
        onGroupNameChange={setGroupNameInput}
        onSaveGroup={saveGroupDialog}
        onCloseRegisterDialog={() => setRegisterDialogOpen(false)}
        onRegisterOperation={handleRegisterOperation}
      />
    </Box>
  )
}

export default App
