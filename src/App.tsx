import { useEffect, useMemo, useRef, useState } from "react"
import { Box } from "@mui/material"
import {
  assignContextGroup,
  createLibraryScript,
  createGroup,
  deleteGroup as deleteGroupApi,
  discoverLocalScripts,
  discoverRepositories,
  listLibraryScripts,
  listRecentRuns,
  loadWorkbenchConfig,
  mapDiscoveredRepositories,
  mapDiscoveredScripts,
  openRepositoryInVSCode,
  refreshRepositoryGit,
  registerOperation,
  removeOperation as removeOperationApi,
  renameGroup,
  saveGlobalSettings,
  setContextTrusted,
  startRun,
  stopRun as stopRunApi,
  validateOperation,
} from "./api"
import {
  clearRun,
  createAdHocRun,
  createOperationRun,
  filterContexts,
  moveContextToGroup as moveContextToGroupInList,
  removeOperation as removeOperationInList,
  removeRun,
  toggleOperationHidden,
} from "./appLogic"
import {
  clearTerminalOutput,
  discardTerminalOutput,
  emitTerminalOutput,
} from "./terminalOutput"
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
  GlobalSettings,
  LibraryScript,
  Operation,
  OperationArgValue,
  ProcessEvent,
  TerminalRun,
  WorkingContext,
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
  trusted: false,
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
  const [trustPromptContextId, setTrustPromptContextId] = useState("")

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

  const discoverContexts = async (contexts: WorkingContext[]) => {
    const discoveredScripts = (
      await Promise.all(contexts.map((context) => discoverLocalScripts(context)))
    ).flat()
    return mapDiscoveredScripts(discoveredScripts)
  }

  const mergeDiscoveredOperations = (
    existingOperations: Operation[],
    discoveredOperations: Operation[],
  ) => {
    const savedById = new Map(
      existingOperations
        .filter((operation) => operation.source === "discovered")
        .map((operation) => [operation.id, operation]),
    )

    return [
      ...existingOperations.filter((operation) => operation.source !== "discovered"),
      ...discoveredOperations.map((operation) => ({
        ...operation,
        hidden: savedById.get(operation.id)?.hidden,
      })),
    ]
  }

  useEffect(() => {
    let active = true

    const loadWorkbench = async () => {
      try {
        const config = await loadWorkbenchConfig()
        if (!active) return

        setGlobalSettings(config.globalSettings)
        setGroups(config.groups.length > 0 ? config.groups : defaultGroups)
        if (config.operations.length > 0) setOperations(config.operations)
        if (config.libraryScripts.length > 0) {
          setScripts(config.libraryScripts)
          setSelectedScriptId(config.libraryScripts[0].id)
        }
        const libraryScripts = await listLibraryScripts(config.globalSettings.scriptLibraryPath)
        if (!active) return
        setScripts(libraryScripts)
        setSelectedScriptId(libraryScripts[0]?.id ?? "")

        const discoveredContexts = mapDiscoveredRepositories(
          await discoverRepositories(config.globalSettings.discoveryFolders),
          config.contextAssignments,
          config.groups[0]?.id ?? defaultGroups[0].id,
          config.trustedContextIds,
        )
        if (!active) return

        setContexts(discoveredContexts)
        setActiveContextId(discoveredContexts[0]?.id ?? "")
        const recentRuns = await listRecentRuns()
        if (!active) return
        setRuns(
          recentRuns.map<TerminalRun>((run) => ({
            id: run.runId,
            operationId: run.operationId,
            title: run.title,
            contextId: run.contextId,
            contextLabel: run.contextLabel,
            branch: run.branch,
            workingDir: run.workingDir,
            command: run.command,
            startedAt: run.startedAt,
            status: run.status.status === "running" ? "stopped" : run.status.status,
            duration: "persisted",
            clearCount: 0,
          })),
        )
        setActiveRunId(recentRuns[0]?.runId ?? "")
        const initialContext = discoveredContexts[0]
        setTrustPromptContextId(initialContext && !initialContext.trusted ? initialContext.id : "")
        const discoveredOperations = await discoverContexts(discoveredContexts)
        if (!active) return
        setOperations((current) => mergeDiscoveredOperations(current, discoveredOperations))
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
      const discoveredContexts = mapDiscoveredRepositories(
        await discoverRepositories(globalSettings.discoveryFolders),
        contextAssignments,
        groups[0]?.id ?? defaultGroups[0].id,
        contexts.filter((context) => context.trusted).map((context) => context.id),
      )
      setContexts(discoveredContexts)
      setActiveContextId((current) =>
        discoveredContexts.some((context) => context.id === current)
          ? current
          : (discoveredContexts[0]?.id ?? ""),
      )
      const discoveredOperations = await discoverContexts(discoveredContexts)
      setOperations((current) => mergeDiscoveredOperations(current, discoveredOperations))
    } catch (error) {
      reportBackendError("refresh repository discovery", error)
    } finally {
      setRefreshingRepositories(false)
    }
  }

  const updateGlobalSettings = (settings: GlobalSettings) => {
    setGlobalSettings(settings)
    void saveGlobalSettings(settings).catch((error) =>
      reportBackendError("save global settings", error),
    )
  }

  const selectContext = (contextId: string) => {
    const selectedContext = contexts.find((context) => context.id === contextId)
    setActiveContextId(contextId)
    setActiveArea("project")

    if (!selectedContext) return
    if (!selectedContext.trusted) setTrustPromptContextId(contextId)

    void refreshRepositoryGit(selectedContext.path)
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
      await openRepositoryInVSCode(context.path)
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error)
      setOpenEditorError(`Could not open ${context.label} in VS Code: ${details}`)
    }
  }

  const moveContextToGroup = (contextId: string, groupId: string) => {
    void assignContextGroup(contextId, groupId)
      .then(() => {
        setContexts((previous) => moveContextToGroupInList(previous, contextId, groupId))
        setExpandedGroups((previous) => ({ ...previous, [groupId]: true }))
        setContextMenu(null)
      })
      .catch((error) => reportBackendError("assign repository group", error))
  }

  const updateContextTrust = (contextId: string, trusted: boolean) => {
    void setContextTrusted(contextId, trusted)
      .then(() =>
        setContexts((previous) =>
          previous.map((context) => (context.id === contextId ? { ...context, trusted } : context)),
        ),
      )
      .catch((error) => reportBackendError("update repository trust", error))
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
        const created = await createGroup(trimmed)
        setGroups((previous) => [...previous, created])
        setExpandedGroups((previous) => ({ ...previous, [created.id]: true }))
      } else {
        await renameGroup(groupDialog.group.id, trimmed)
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
    void deleteGroupApi(groupId)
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
    void validateOperation(operation, activeContext.path)
      .then(() => registerOperation(operation))
      .then(() => setOperations((previous) => [operation, ...previous]))
      .catch((error) => reportBackendError("register operation", error))
  }

  const handleRemoveOperation = (operationId: string) => {
    void removeOperationApi(operationId)
      .then(() => setOperations((previous) => removeOperationInList(previous, operationId)))
      .catch((error) => reportBackendError("remove operation", error))
  }

  const handleToggleOperationHidden = (operationId: string) => {
    const operation = operations.find((item) => item.id === operationId)
    if (!operation) return
    const updated = toggleOperationHidden([operation], operationId)[0]
    void registerOperation(updated)
      .then(() => setOperations((previous) => toggleOperationHidden(previous, operationId)))
      .catch((error) => reportBackendError("update operation", error))
  }

  const handleUpdateOperation = (operation: Operation) => {
    void validateOperation(operation, activeContext.path)
      .then(() => registerOperation(operation))
      .then(() =>
        setOperations((previous) =>
          previous.map((existing) => (existing.id === operation.id ? operation : existing)),
        ),
      )
      .catch((error) => reportBackendError("update operation", error))
  }

  const handleRunOperation = (
    operation: Operation,
    values: Record<string, OperationArgValue>,
    command: string,
  ) => {
    if (!activeContext.trusted) {
      setTrustPromptContextId(activeContext.id)
      return
    }

    const newId = `run-${Date.now()}`
    const startedAt = new Date().toISOString()
    const newRun = createOperationRun(
      operation,
      activeContext,
      command,
      newId,
      startedAt,
    )

    setRuns((previous) => [newRun, ...previous])
    setActiveRunId(newId)
    if (globalSettings.autoExpandPtyOnRun) setPtyOpen(true)

    void startRun(
      newId,
      activeContext.id,
      operation,
      values,
      operation.mode === "long-running",
      startedAt,
      activeContext.label,
      activeContext.branch,
      command,
      (event) =>
      handleProcessEvent(newId, event),
    ).catch((error) => {
      reportBackendError("start operation", error)
      setRuns((previous) =>
        previous.map((run) => (run.id === newId ? { ...run, status: "failed" } : run)),
      )
      emitTerminalOutput(newId, `\r\n! ${String(error)}`)
    })
  }

  const handleRunAdHoc = (rawCommand: string) => {
    if (!activeContext.trusted) {
      setTrustPromptContextId(activeContext.id)
      return
    }

    const newId = `run-${Date.now()}`
    const startedAt = new Date().toISOString()
    const operation: Operation = {
      id: `adhoc-${newId}`,
      name: rawCommand.split(/\s+/)[0] || "Ad hoc",
      category: "Dev",
      description: "Ad hoc command",
      source: "ad-hoc",
      adHocKind: "command",
      adHocCommand: rawCommand,
      ownerRepo: activeContext.repoName,
      mode: "one-shot",
      args: [],
      presets: [],
    }
    const newRun = createAdHocRun(rawCommand, activeContext, newId, startedAt)
    setRuns((previous) => [newRun, ...previous])
    setActiveRunId(newId)
    setPtyOpen(true)

    void startRun(
      newId,
      activeContext.id,
      operation,
      {},
      true,
      startedAt,
      activeContext.label,
      activeContext.branch,
      rawCommand,
      (event) =>
      handleProcessEvent(newId, event),
    ).catch((error) => {
      reportBackendError("start ad hoc command", error)
      setRuns((previous) =>
        previous.map((run) => (run.id === newId ? { ...run, status: "failed" } : run)),
      )
      emitTerminalOutput(newId, `\r\n! ${String(error)}`)
    })
  }

  const handleProcessEvent = (runId: string, event: ProcessEvent) => {
    if (event.kind === "output") {
      emitTerminalOutput(runId, event.data)
      return
    }
    if (event.kind === "completed") {
      const exitCode = Number.isInteger(event.exitCode) ? event.exitCode : null
      emitTerminalOutput(
        runId,
        exitCode === null
          ? "\r\nProcess exited without a numeric status"
          : `\r\nProcess exited with code ${exitCode}`,
      )
    } else if (event.kind === "stopped") {
      emitTerminalOutput(runId, "\r\nProcess stopped")
    } else if (event.kind === "error") {
      emitTerminalOutput(runId, `\r\n! ${event.message}`)
    }

    setRuns((previous) =>
      previous.map((run) => {
        if (run.id !== runId) return run
        switch (event.kind) {
          case "completed":
            return {
              ...run,
              status: event.exitCode === 0 ? "success" : "failed",
              duration: "complete",
            }
          case "stopped":
            return { ...run, status: "stopped" }
          case "error":
            return { ...run, status: "failed" }
          case "started":
            return run
        }
      }),
    )
  }

  const handleStopRun = (runId: string) => {
    void stopRunApi(runId).catch((error) => reportBackendError("stop process", error))
  }

  const handleClearRun = (runId: string) => {
    clearTerminalOutput(runId)
    setRuns((previous) => clearRun(previous, runId))
  }

  const handleCloseRun = (runId: string) => {
    const run = runs.find((item) => item.id === runId)
    if (run?.status === "running") {
      void stopRunApi(runId).catch((error) => reportBackendError("stop process", error))
    }
    discardTerminalOutput(runId)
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
          onUpdateOperation={handleUpdateOperation}
          onChangeGroup={moveContextToGroup}
          onChangeTrust={updateContextTrust}
          onChangePipeline={(stages) =>
            setCheckPipelines((previous) => ({
              ...previous,
              [activeContext.repoName]: stages,
            }))
          }
          onSelectScript={setSelectedScriptId}
          onAddScript={(created) => {
            void createLibraryScript(created)
              .then(() => setScripts((previous) => [created, ...previous]))
              .catch((error) => reportBackendError("register script", error))
          }}
          onOpenGlobalSettings={() => setActiveArea("app-settings")}
          onUpdateGlobalSettings={updateGlobalSettings}
          onGlobalSettingsError={(error) =>
            reportBackendError("open discovery folder picker", error)
          }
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
        trustPromptContextId={trustPromptContextId}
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
        onCloseTrustPrompt={() => setTrustPromptContextId("")}
        onTrustPromptContext={(contextId) => {
          updateContextTrust(contextId, true)
          setTrustPromptContextId("")
        }}
      />
    </Box>
  )
}

export default App
