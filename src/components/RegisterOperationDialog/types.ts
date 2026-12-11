import type {
  AdHocKind,
  LibraryScript,
  Operation,
  OperationCategory,
  ScriptRuntime,
  WorkingContext,
} from "../../types"

export type RegistrableSource = "script-library" | "local-project" | "ad-hoc"

export type RegisterOperationDialogProps = {
  open: boolean
  onClose: () => void
  context: WorkingContext
  scripts: LibraryScript[]
  scriptLibraryPath: string
  initialAdHocCommand?: string
  onRegister: (operation: Operation) => void
}

export type DraftArg = {
  label: string
  flag: string
  type: "text" | "boolean" | "number"
  defaultValue: string
}

export type SourceFieldsProps = {
  source: RegistrableSource
  scripts: LibraryScript[]
  scriptLibraryPath: string
  scriptId: string
  projectScriptPath: string
  projectRuntime: ScriptRuntime | "executable"
  adHocKind: AdHocKind
  adHocCommand: string
  onSourceChange: (source: RegistrableSource) => void
  onScriptIdChange: (scriptId: string) => void
  onProjectScriptPathChange: (path: string) => void
  onProjectRuntimeChange: (runtime: ScriptRuntime | "executable") => void
  onAdHocKindChange: (kind: AdHocKind) => void
  onAdHocCommandChange: (command: string) => void
}

export type OperationDetailsFormProps = {
  repoName: string
  name: string
  category: OperationCategory
  description: string
  mode: "one-shot" | "long-running"
  repoOnly: boolean
  destructive: boolean
  draftArgs: DraftArg[]
  onNameChange: (name: string) => void
  onCategoryChange: (category: OperationCategory) => void
  onDescriptionChange: (description: string) => void
  onModeChange: (mode: "one-shot" | "long-running") => void
  onRepoOnlyChange: (repoOnly: boolean) => void
  onDestructiveChange: (destructive: boolean) => void
  onAddDraftArg: () => void
  onUpdateDraftArg: (index: number, patch: Partial<DraftArg>) => void
  onRemoveDraftArg: (index: number) => void
}
