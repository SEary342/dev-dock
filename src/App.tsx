import { useMemo, useRef, useState } from "react"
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
import {
  initialContextGroups,
  initialGlobalSettings,
  initialLibraryScripts,
  initialOperations,
  initialRuns,
  initialWorkingContexts,
} from "./workbenchData"
import type {
  ContextGroup,
  GlobalSettings,
  LibraryScript,
  Operation,
  OperationArgValue,
  TerminalRun,
  WorkingContext,
} from "./types"

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [searchValue, setSearchValue] = useState("")
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [groups, setGroups] = useState<ContextGroup[]>(initialContextGroups)
  const [contexts, setContexts] = useState<WorkingContext[]>(initialWorkingContexts)
  const [activeContextId, setActiveContextId] = useState(initialWorkingContexts[0].id)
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

  const [operations, setOperations] = useState<Operation[]>(initialOperations)
  const [checkPipelines, setCheckPipelines] = useState<Record<string, CheckPipelineStage[]>>({
    "dev-dock": initialDevDockCheckPipeline,
  })
  const [registerDialogOpen, setRegisterDialogOpen] = useState(false)
  const [scripts, setScripts] = useState<LibraryScript[]>(initialLibraryScripts)
  const [selectedScriptId, setSelectedScriptId] = useState(initialLibraryScripts[0].id)
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>(initialGlobalSettings)

  const [runs, setRuns] = useState<TerminalRun[]>(initialRuns)
  const [activeRunId, setActiveRunId] = useState(initialRuns[0].id)
  const [ptyOpen, setPtyOpen] = useState(false)

  const activeContext = contexts.find((context) => context.id === activeContextId) ?? contexts[0]
  const activeCheckPipeline = checkPipelines[activeContext.repoName] ?? []

  const filteredContexts = useMemo(
    () => filterContexts(contexts, searchValue),
    [contexts, searchValue],
  )

  const runningCount = runs.filter((run) => run.status === "running").length

  const selectContext = (contextId: string) => {
    setActiveContextId(contextId)
    setActiveArea("project")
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
    setContexts((previous) => moveContextToGroupInList(previous, contextId, groupId))
    setExpandedGroups((previous) => ({ ...previous, [groupId]: true }))
    setContextMenu(null)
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

  const saveGroupDialog = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = groupNameInput.trim()
    if (!trimmed || !groupDialog) return
    if (groupDialog.mode === "create") {
      const id = `group-${Date.now()}`
      setGroups((previous) => [...previous, { id, name: trimmed }])
      setExpandedGroups((previous) => ({ ...previous, [id]: true }))
    } else {
      setGroups((previous) =>
        previous.map((group) =>
          group.id === groupDialog.group.id ? { ...group, name: trimmed } : group,
        ),
      )
    }
    setGroupDialog(null)
  }

  const deleteGroup = (groupId: string) => {
    if (groups.length <= 1) return
    const fallbackGroup = groups.find((group) => group.id !== groupId)
    if (!fallbackGroup) return
    setContexts((previous) =>
      previous.map((context) =>
        context.groupId === groupId ? { ...context, groupId: fallbackGroup.id } : context,
      ),
    )
    setGroups((previous) => previous.filter((group) => group.id !== groupId))
    setGroupMenu(null)
  }

  const handleRegisterOperation = (operation: Operation) => {
    setOperations((previous) => [operation, ...previous])
  }

  const handleRemoveOperation = (operationId: string) => {
    setOperations((previous) => removeOperation(previous, operationId))
  }

  const handleToggleOperationHidden = (operationId: string) => {
    setOperations((previous) => toggleOperationHidden(previous, operationId))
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
          onAddScript={(created) => setScripts((previous) => [created, ...previous])}
          onOpenGlobalSettings={() => setActiveArea("app-settings")}
          onUpdateGlobalSettings={setGlobalSettings}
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
