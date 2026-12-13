import type {
  ContextGroup,
  GlobalSettings,
  LibraryScript,
  Operation,
  WorkingContext,
} from "../../types"

export type ProjectSettingsPanelProps = {
  context: WorkingContext
  groups: ContextGroup[]
  operations: Operation[]
  onChangeGroup: (contextId: string, groupId: string) => void
  onOpenRegisterDialog: () => void
  onRemoveOperation: (operationId: string) => void
  onChangeTrust: (contextId: string, trusted: boolean) => void
}

export type ScriptLibraryViewProps = {
  scripts: LibraryScript[]
  operations: Operation[]
  selectedScriptId: string
  scriptLibraryPath: string
  onSelectScript: (scriptId: string) => void
  onAddScript: (script: LibraryScript) => void
  onOpenGlobalSettings: () => void
}

export type AppSettingsViewProps = {
  settings: GlobalSettings
  onUpdateSettings: (next: GlobalSettings) => void
  onPickerError: (error: unknown) => void
}
