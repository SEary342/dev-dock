import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Box } from "@mui/material"
import {
  assignContextGroup,
  createLibraryScript,
  createGroup,
  deleteGroup as deleteGroupApi,
  discoverLocalScripts,
  discoverRepositories,
  inspectRepositoryDetails,
  listLibraryScripts,
  loadCachedRepositories,
  loadWorkbenchConfig,
  mapDiscoveredRepositories,
  mapDiscoveredScripts,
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
  sortContextsByOrder,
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
import { useProcessRuns } from "./hooks/useProcessRuns"
import { useOperationActions } from "./hooks/useOperationActions"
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
  const [refreshingRepositories, setRefreshingRepositories] = useState(false)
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
  const [checkPipelines, setCheckPipelines] = useState<Record<string, CheckPipelineStage[]>>({
    "dev-dock": initialDevDockCheckPipeline,
  })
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
  const activeCheckPipeline = checkPipelines[activeContext.repoName] ?? []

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
  } = useProcessRuns({
    activeContext,
    autoExpandPtyOnRun: globalSettings.autoExpandPtyOnRun,
    setPtyOpen,
    setTrustPromptContextId,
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

  const mergeDiscoveredOperationsForRepo = useCallback(
    (
      existingOperations: Operation[],
      repoName: string,
      discoveredOperations: Operation[],
      replaceAllDiscovered = false,
    ) => {
      const savedById = new Map(
        existingOperations
          .filter((operation) => operation.source === "discovered")
          .map((operation) => [operation.id, operation]),
      )

      const retained = replaceAllDiscovered
        ? existingOperations.filter((operation) => operation.source !== "discovered")
        : existingOperations.filter(
            (operation) => operation.source !== "discovered" || operation.ownerRepo !== repoName,
          )

      return [
        ...retained,
        ...discoveredOperations.map((operation) => ({
          ...operation,
          hidden: savedById.get(operation.id)?.hidden,
        })),
      ]
    },
    [],
  )

  const hydrateContextJit = useCallback(
    (context: WorkingContext, options?: { forceDetails?: boolean; replaceAllDiscovered?: boolean }) => {
      void discoverLocalScripts(context)
        .then((scripts) => {
          const mapped = mapDiscoveredScripts(scripts)
          setOperations((current) =>
            mergeDiscoveredOperationsForRepo(
              current,
              context.repoName,
              mapped,
              options?.replaceAllDiscovered ?? false,
            ),
          )
        })
        .catch(() => {
          // Non-fatal: repository may not have local scripts or may have moved.
        })

      if (options?.forceDetails || context.repoTypes.length === 0) {
        void inspectRepositoryDetails(context.path)
          .then((details) => {
            setContexts((previous) =>
              previous.map((item) =>
                item.id === context.id
                  ? {
                      ...item,
                      repoTypes: details.repoTypes,
                      fileTypes: details.fileTypes,
                      tags: details.repoTypes.map((repoType) => repoType.toLowerCase()),
                    }
                  : item,
              ),
            )
          })
          .catch(() => {
            // Non-fatal: details can be inspected on next selection or refresh.
          })
      }
    },
    [mergeDiscoveredOperationsForRepo],
  )

  useEffect(() => {
    let active = true

    const loadWorkbench = async () => {
      setRefreshingRepositories(true)
      try {
        const config = await loadWorkbenchConfig()
        if (!active) return

        setGlobalSettings(config.globalSettings)
        setGroups(config.groups)
        if (config.operations.length > 0) setOperations(config.operations)

        if (config.libraryScripts.length > 0) {
          setScripts(config.libraryScripts)
          setSelectedScriptId(config.libraryScripts[0].id)
        }

        const [libraryScripts, cachedRepositories] = await Promise.all([
          listLibraryScripts(config.globalSettings.scriptLibraryPath),
          loadCachedRepositories(config.globalSettings.discoveryFolders).catch(() => []),
        ])
        if (!active) return

        setScripts(libraryScripts)
        setSelectedScriptId(libraryScripts[0]?.id ?? "")

        let initialSelectedId = ""
        if (cachedRepositories.length > 0) {
          const cachedContexts = sortContextsByOrder(
            mapDiscoveredRepositories(
              cachedRepositories,
              config.contextAssignments,
              config.trustedContextIds,
            ),
            config.contextOrder ?? [],
          )
          setContexts(cachedContexts)
          const initialCached = cachedContexts[0]
          if (initialCached) {
            initialSelectedId = initialCached.id
            setActiveContextId(initialCached.id)
            setTrustPromptContextId(!initialCached.trusted ? initialCached.id : "")
            hydrateContextJit(initialCached)
          }
        }

        const discoveredContexts = sortContextsByOrder(
          mapDiscoveredRepositories(
            await discoverRepositories(config.globalSettings.discoveryFolders),
            config.contextAssignments,
            config.trustedContextIds,
          ),
          config.contextOrder ?? [],
        )
        if (!active) return

        setContexts(discoveredContexts)
        const nextActive =
          discoveredContexts.find((context) => context.id === initialSelectedId) ??
          discoveredContexts[0]
        setActiveContextId(nextActive?.id ?? "")
        setTrustPromptContextId(nextActive && !nextActive.trusted ? nextActive.id : "")

        if (nextActive && nextActive.id !== initialSelectedId) {
          hydrateContextJit(nextActive)
        }
      } catch (error) {
        if (!active) return
        const details = error instanceof Error ? error.message : String(error)
        setOpenEditorError(`Could not load DevDock configuration: ${details}`)
      } finally {
        if (active) setRefreshingRepositories(false)
      }
    }

    void loadWorkbench()

    return () => {
      active = false
    }
  }, [hydrateContextJit])

  const refreshRepositories = async () => {
    setRefreshingRepositories(true)

    try {
      const contextAssignments = Object.fromEntries(
        contexts
          .filter((context) => context.groupId)
          .map((context) => [context.id, context.groupId]),
      )

      const discoveredContexts = sortContextsByOrder(
        mapDiscoveredRepositories(
          await discoverRepositories(globalSettings.discoveryFolders),
          contextAssignments,
          contexts.filter((context) => context.trusted).map((context) => context.id),
        ),
        contexts.map((context) => context.id),
      )

      setContexts(discoveredContexts)
      const nextActive =
        discoveredContexts.find((context) => context.id === activeContextId) ??
        discoveredContexts[0]
      setActiveContextId(nextActive?.id ?? "")

      if (nextActive) {
        hydrateContextJit(nextActive, { forceDetails: true, replaceAllDiscovered: true })
      } else {
        setOperations((current) => current.filter((operation) => operation.source !== "discovered"))
      }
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
          activeCheckPipeline={activeCheckPipeline}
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
