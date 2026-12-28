import type { RefObject } from "react"
import type {
  ContextGroup,
  LibraryScript,
  Operation,
  PipelineRun,
  PipelineStage,
  TerminalRun,
  WorkingContext,
} from "../../types"

export type ActiveArea = "project" | "scripts" | "docker" | "app-settings"
export type ProjectTab = "operations" | "pipeline" | "settings"

export type AppSidebarProps = {
  open: boolean
  searchValue: string
  searchInputRef: RefObject<HTMLInputElement | null>
  groups: ContextGroup[]
  contexts: WorkingContext[]
  filteredContexts: WorkingContext[]
  expandedGroups: Record<string, boolean>
  activeArea: ActiveArea
  activeContext: WorkingContext
  runs: TerminalRun[]
  scripts: LibraryScript[]
  onToggleOpen: () => void
  onRefreshRepositories: () => void
  refreshingRepositories: boolean
  onSearchChange: (value: string) => void
  onCreateGroup: () => void
  onToggleGroup: (groupId: string) => void
  onSetAllGroupsExpanded: (expanded: boolean) => void
  onOpenGroupMenu: (anchorEl: HTMLElement, group: ContextGroup) => void
  onReorderGroups: (draggedId: string, targetId: string, position: "before" | "after") => void
  onSelectContext: (contextId: string) => void
  onOpenContext: (context: WorkingContext) => void
  onOpenContextMenu: (anchorEl: HTMLElement, context: WorkingContext) => void
  onMoveContextToGroup: (contextId: string, groupId: string) => void
  onReorderContext: (
    draggedId: string,
    targetId: string,
    position: "before" | "after",
    targetGroupId: string,
  ) => void
  onSetActiveArea: (area: ActiveArea) => void
}

export type ContextBarProps = {
  activeArea: ActiveArea
  activeContext: WorkingContext
  projectTab: ProjectTab
  scriptLibraryPath: string
  onProjectTabChange: (tab: ProjectTab) => void
  onSetActiveArea: (area: ActiveArea) => void
}

export type PrimaryWorkspaceProps = {
  activeArea: ActiveArea
  projectTab: ProjectTab
  activeContext: WorkingContext
  groups: ContextGroup[]
  operations: Operation[]
  scripts: LibraryScript[]
  scriptLibraryPath: string
  uvBinary: string
  confirmModifyingOps: boolean
  runs: TerminalRun[]
  terminalRuns: TerminalRun[]
  activeCheckPipeline: PipelineStage[]
  activePipelineRun: PipelineRun | null
  pipelineError: string | null
  selectedScriptId: string
  globalSettings: import("../../types").GlobalSettings
  ptyOpen: boolean
  activeRunId: string
  onRunOperation: (
    operation: Operation,
    values: Record<string, import("../../types").OperationArgValue>,
    command: string,
  ) => void
  onStopRun: (runId: string) => void
  onClearRun: (runId: string) => void
  onCloseRun: (runId: string) => void
  onCloseAllRuns: () => void
  onInspectScript: (scriptId: string) => void
  onOpenRegisterDialog: () => void
  onRemoveOperation: (operationId: string) => void
  onToggleHidden: (operationId: string) => void
  onUpdateOperation: (operation: Operation) => void
  onChangeGroup: (contextId: string, groupId: string) => void
  onChangeTrust: (contextId: string, trusted: boolean) => void
  onRequestTrust: (contextId: string) => void
  onChangePipeline: (stages: PipelineStage[]) => void
  onStartPipeline: () => Promise<void> | void
  onRetryStage: (stageId: string) => Promise<void> | void
  onRetryJob: (stageId: string, jobId: string) => Promise<void> | void
  onCancelPipeline: (runId: string) => void
  onClearPipelineError: () => void
  onInspectJobOutput: (processRunId: string) => void
  onSelectScript: (scriptId: string) => void
  onAddScript: (script: LibraryScript) => void
  onOpenGlobalSettings: () => void
  onUpdateGlobalSettings: (settings: import("../../types").GlobalSettings) => void
  onGlobalSettingsError: (error: unknown) => void
  onTogglePty: () => void
  onSelectRun: (runId: string) => void
  onRunAdHoc: (command: string) => void
}

export type OpenInDirButtonProps = {
  targetPath: string
  dense?: boolean
  createIfMissing?: boolean
  onError?: (message: string) => void
}
