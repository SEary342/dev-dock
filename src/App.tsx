import { useCallback, useMemo, useRef, useState } from "react"
import { Box } from "@mui/material"
import {
  assignContextGroup,
  createLibraryScript,
  createGroup,
  deleteGroup as deleteGroupApi,
  openRepositoryInVSCode,
  refreshRepositoryGit,
  renameGroup,
  reorderContexts as reorderContextsApi,
  reorderGroups as reorderGroupsApi,
  revealInFileManager,
  saveGlobalSettings,
  setContextTrusted,
} from "./api"
import {
  filterContexts,
  moveContextToGroup as moveContextToGroupInList,
  moveContextToPosition,
  reorderListById,
} from "./appLogic"
import {
  AppOverlays,
  AppSidebar,
  ContextBar,
  PrimaryWorkspace,
  type ActiveArea,
  type ProjectTab,
} from "./components/AppShell"
import { usePipelineRuns } from "./hooks/usePipelineRuns"
import { useProcessRuns } from "./hooks/useProcessRuns"
import { useOperationActions } from "./hooks/useOperationActions"
import { useWorkbenchDiscovery } from "./hooks/useWorkbenchDiscovery"
import type {
  ContextGroup,
  GlobalSettings,
  LibraryScript,
  Operation,
  WorkingContext,
} from "./types"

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

  const [groups, setGroups] = useState<ContextGroup[]>([])
  const [contexts, setContexts] = useState<WorkingContext[]>([])
  const [activeContextId, setActiveContextId] = useState("")
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({})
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
  const [registerDialogOpen, setRegisterDialogOpen] = useState(false)
  const [scripts, setScripts] = useState<LibraryScript[]>([])
  const [selectedScriptId, setSelectedScriptId] = useState("")
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>(defaultGlobalSettings)

  const [ptyOpen, setPtyOpen] = useState(false)

  const reportBackendError = useCallback((action: string, error: unknown) => {
    const details = error instanceof Error ? error.message : String(error)
    setOpenEditorError(`Could not ${action}: ${details}`)
  }, [])

  const activeContext =
    contexts.find((context) => context.id === activeContextId) ?? contexts[0] ?? emptyWorkingContext

  const {
    runs,
    terminalRuns,
    activeRunId,
    selectRun,
    handleRunOperation,
    handleRunAdHoc,
    handleStopRun,
    handleClearRun,
    handleCloseRun,
    handleCloseAllRuns,
    upsertExternalRun,
    openRunInDrawer,
  } = useProcessRuns({
    activeContext,
    autoExpandPtyOnRun: globalSettings.autoExpandPtyOnRun,
    setPtyOpen,
    setTrustPromptContextId,
    reportBackendError,
  })

  const {
    activePipeline,
    activePipelineRun,
    pipelineError,
    clearPipelineError,
    handleChangeStages,
    handleStartPipeline,
    handleRetryStage,
    handleRetryJob,
    handleCancelPipeline,
    handleInspectJobOutput,
  } = usePipelineRuns({
    activeContext,
    operations,
    upsertExternalRun,
    openRunInDrawer,
    reportBackendError,
  })

  const {
    handleRegisterOperation,
    handleRemoveOperation,
    handleToggleOperationHidden,
    handleUpdateOperation,
  } = useOperationActions({
    activeContextPath: activeContext.path,
    operations,
    setOperations,
    reportBackendError,
  })

  const filteredContexts = useMemo(
    () => filterContexts(contexts, searchValue),
    [contexts, searchValue],
  )

  const { refreshingRepositories, hydrateContextJit, refreshRepositories } = useWorkbenchDiscovery({
    contexts,
    activeContextId,
    globalSettings,
    setContexts,
    setActiveContextId,
    setGroups,
    setOperations,
    setScripts,
    setSelectedScriptId,
    setGlobalSettings,
    setTrustPromptContextId,
    setOpenEditorError,
    reportBackendError,
  })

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
    try {
      window.localStorage.setItem("devdock.lastActiveContextId", contextId)
    } catch {
      // Ignore storage errors in restricted environments.
    }

    if (!selectedContext) return
    if (!selectedContext.trusted) setTrustPromptContextId(contextId)

    hydrateContextJit(selectedContext)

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

  const revealContextInFileManager = async (context: WorkingContext) => {
    setContextMenu(null)
    try {
      await revealInFileManager(context.path, false)
    } catch (error) {
      reportBackendError(`open ${context.label} in file manager`, error)
    }
  }

  const runForGroupContexts = async (
    group: ContextGroup,
    actionLabel: string,
    run: (context: WorkingContext) => Promise<void>,
  ) => {
    setGroupMenu(null)
    const groupContexts = contexts.filter((context) => context.groupId === group.id)
    if (groupContexts.length === 0) return

    const results = await Promise.allSettled(groupContexts.map(run))
    const failed = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    )
    if (failed) {
      reportBackendError(`${actionLabel} for ${group.name}`, failed.reason)
    }
  }

  const moveContextToGroup = (contextId: string, groupId: string) => {
    void assignContextGroup(contextId, groupId)
      .then(() => {
        setContexts((previous) => moveContextToGroupInList(previous, contextId, groupId))
        if (groupId) {
          setExpandedGroups((previous) => ({ ...previous, [groupId]: true }))
        }
        setContextMenu(null)
      })
      .catch((error) => reportBackendError("assign repository group", error))
  }

  const handleReorderGroups = (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
  ) => {
    const nextGroups = reorderListById(groups, draggedId, targetId, position)
    if (nextGroups === groups) return
    setGroups(nextGroups)
    void reorderGroupsApi(nextGroups.map((group) => group.id)).catch((error) =>
      reportBackendError("reorder groups", error),
    )
  }

  const handleReorderContext = (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
    targetGroupId: string,
  ) => {
    const draggedContext = contexts.find((context) => context.id === draggedId)
    if (!draggedContext) return

    const nextContexts = moveContextToPosition(
      contexts,
      draggedId,
      targetId,
      position,
      targetGroupId,
    )
    setContexts(nextContexts)
    if (targetGroupId) {
      setExpandedGroups((previous) => ({ ...previous, [targetGroupId]: true }))
    }

    void reorderContextsApi(nextContexts.map((context) => context.id)).catch((error) =>
      reportBackendError("reorder repositories", error),
    )
    if (draggedContext.groupId !== targetGroupId) {
      void assignContextGroup(draggedId, targetGroupId).catch((error) =>
        reportBackendError("assign repository group", error),
      )
    }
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
    void deleteGroupApi(groupId)
      .then(() => {
        setContexts((previous) =>
          previous.map((context) =>
            context.groupId === groupId ? { ...context, groupId: "" } : context,
          ),
        )
        setGroups((previous) => previous.filter((group) => group.id !== groupId))
        setExpandedGroups((previous) => {
          const next = { ...previous }
          delete next[groupId]
          return next
        })
        setGroupMenu(null)
      })
      .catch((error) => reportBackendError("delete repository group", error))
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
            [groupId]: !(previous[groupId] ?? true),
          }))
        }
        onSetAllGroupsExpanded={(expanded) =>
          setExpandedGroups(Object.fromEntries(groups.map((group) => [group.id, expanded])))
        }
        onOpenGroupMenu={(anchorEl, group) => setGroupMenu({ anchorEl, group })}
        onReorderGroups={handleReorderGroups}
        onSelectContext={selectContext}
        onOpenContext={(context) => void openContextInVSCode(context)}
        onOpenContextMenu={(anchorEl, context) => setContextMenu({ anchorEl, context })}
        onMoveContextToGroup={moveContextToGroup}
        onReorderContext={handleReorderContext}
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
          scriptLibraryPath={globalSettings.scriptLibraryPath}
          onProjectTabChange={setProjectTab}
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
          terminalRuns={terminalRuns}
          activeCheckPipeline={activePipeline.stages}
          activePipelineRun={activePipelineRun}
          pipelineError={pipelineError}
          selectedScriptId={selectedScriptId}
          globalSettings={globalSettings}
          ptyOpen={ptyOpen}
          activeRunId={activeRunId}
          onRunOperation={handleRunOperation}
          onStopRun={handleStopRun}
          onClearRun={handleClearRun}
          onCloseRun={handleCloseRun}
          onCloseAllRuns={handleCloseAllRuns}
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
          onRequestTrust={setTrustPromptContextId}
          onChangePipeline={handleChangeStages}
          onStartPipeline={handleStartPipeline}
          onRetryStage={handleRetryStage}
          onRetryJob={handleRetryJob}
          onCancelPipeline={handleCancelPipeline}
          onClearPipelineError={clearPipelineError}
          onInspectJobOutput={handleInspectJobOutput}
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
          onSelectRun={selectRun}
          onRunAdHoc={handleRunAdHoc}
        />
      </Box>

      <AppOverlays
        openEditorError={openEditorError}
        groupMenu={groupMenu}
        groupMenuHasContexts={Boolean(
          groupMenu && contexts.some((context) => context.groupId === groupMenu.group.id),
        )}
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
        onOpenGroupInVSCode={(group) =>
          void runForGroupContexts(group, "open repositories in VS Code", (context) =>
            openRepositoryInVSCode(context.path),
          )
        }
        onRevealGroupInFileManager={(group) =>
          void runForGroupContexts(group, "open repositories in file manager", (context) =>
            revealInFileManager(context.path, false),
          )
        }
        onRenameGroup={openRenameGroupDialog}
        onDeleteGroup={deleteGroup}
        onCloseContextMenu={() => setContextMenu(null)}
        onRegisterInContext={registerInContext}
        onRevealInFileManager={(context) => void revealContextInFileManager(context)}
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
