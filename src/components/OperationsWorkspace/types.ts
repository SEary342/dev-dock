import type {
  LibraryScript,
  Operation,
  OperationArgValue,
  TerminalRun,
  WorkingContext,
} from "../../types"

export type OperationsWorkspaceProps = {
  context: WorkingContext
  operations: Operation[]
  scripts: LibraryScript[]
  scriptLibraryPath: string
  uvBinary: string
  confirmModifyingOps: boolean
  runs: TerminalRun[]
  trusted: boolean
  onRunOperation: (
    operation: Operation,
    values: Record<string, OperationArgValue>,
    command: string,
  ) => void
  onStopRun: (runId: string) => void
  onInspectScript: (scriptId: string) => void
  onOpenRegisterDialog: () => void
  onRemoveOperation: (operationId: string) => void
  onToggleHidden: (operationId: string) => void
  onUpdateOperation: (operation: Operation) => void
}

export type OperationListProps = {
  operations: Operation[]
  runs: TerminalRun[]
  contextId: string
  selectedOperationId: string | undefined
  query: string
  showHidden: boolean
  hiddenCount: number
  lastRunByOperation: Map<string, TerminalRun>
  trusted: boolean
  onQueryChange: (query: string) => void
  onShowHiddenChange: () => void
  onSelectOperation: (operationId: string) => void
  onQuickRun: (operation: Operation) => void
  onOpenRegisterDialog: () => void
  categoryOptions: string[]
  selectedCategory: string | null
  onSelectCategory: (category: string | null) => void
  sourceOptions: string[]
  selectedSource: string | null
  onSelectSource: (source: string | null) => void
}

export type OperationArgumentFormProps = {
  operation: Operation
  values: Record<string, OperationArgValue>
  contextPath: string
  contextId: string
  activePresetId: string
  onSetValue: (key: string, value: OperationArgValue) => void
  onApplyPreset: (presetId: string) => void
  onReset: () => void
}

export type OperationInspectorProps = {
  operation: Operation
  script: LibraryScript | undefined
  context: WorkingContext
  values: Record<string, OperationArgValue>
  activePresetId: string
  commandPreview: string
  lastRun: TerminalRun | undefined
  activeRun: TerminalRun | undefined
  trusted: boolean
  onSetArgValue: (key: string, value: OperationArgValue) => void
  onApplyPreset: (presetId: string) => void
  onResetArgs: () => void
  onRun: () => void
  onStopRun: (runId: string) => void
  onInspectScript: (scriptId: string) => void
  onRemoveOperation: (operationId: string) => void
  onToggleHidden: (operationId: string) => void
  onUpdateOperation: (operation: Operation) => void
}
