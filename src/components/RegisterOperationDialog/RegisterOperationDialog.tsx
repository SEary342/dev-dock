import { useEffect, useState } from "react"
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from "@mui/material"
import type { AdHocKind, Operation, OperationCategory, ScriptRuntime } from "../../types"
import OperationDetailsForm from "./OperationDetailsForm"
import SourceFields from "./SourceFields"
import type { DraftArg, RegistrableSource, RegisterOperationDialogProps } from "./types"
import { buildOperationArgs, defaultCodeByKind } from "./utils"

export default function RegisterOperationDialog({
  open,
  onClose,
  context,
  scripts,
  scriptLibraryPath,
  initialAdHocCommand,
  onRegister,
}: RegisterOperationDialogProps) {
  const [source, setSource] = useState<RegistrableSource>("script-library")
  const [name, setName] = useState("")
  const [category, setCategory] = useState<OperationCategory>("Quality")
  const [description, setDescription] = useState("")
  const [mode, setMode] = useState<"one-shot" | "long-running">("one-shot")
  const [destructive, setDestructive] = useState(false)
  const [repoOnly, setRepoOnly] = useState(true)
  const [scriptId, setScriptId] = useState(scripts[0]?.id ?? "")
  const [projectScriptPath, setProjectScriptPath] = useState("./scripts/task.sh")
  const [projectRuntime, setProjectRuntime] = useState<ScriptRuntime | "executable">("bash")
  const [adHocKind, setAdHocKind] = useState<AdHocKind>("command")
  const [adHocCommand, setAdHocCommand] = useState(defaultCodeByKind.command)
  const [draftArgs, setDraftArgs] = useState<DraftArg[]>([])

  useEffect(() => {
    if (open && initialAdHocCommand) {
      setSource("ad-hoc")
      setAdHocKind("command")
      setAdHocCommand(initialAdHocCommand)
      setName(initialAdHocCommand.split(" ").slice(0, 3).join(" "))
    }
  }, [initialAdHocCommand, open])

  const resetForm = () => {
    setSource("script-library")
    setName("")
    setCategory("Quality")
    setDescription("")
    setMode("one-shot")
    setDestructive(false)
    setRepoOnly(true)
    setScriptId(scripts[0]?.id ?? "")
    setProjectScriptPath("./scripts/task.sh")
    setProjectRuntime("bash")
    setAdHocKind("command")
    setAdHocCommand(defaultCodeByKind.command)
    setDraftArgs([])
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const addDraftArg = () => {
    setDraftArgs((prev) => [...prev, { label: "", flag: "--arg", type: "text", defaultValue: "" }])
  }

  const updateDraftArg = (index: number, patch: Partial<DraftArg>) => {
    setDraftArgs((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)))
  }

  const removeDraftArg = (index: number) => {
    setDraftArgs((prev) => prev.filter((_, idx) => idx !== index))
  }

  const canSubmit =
    Boolean(name.trim()) &&
    (source === "script-library"
      ? Boolean(scriptId)
      : source === "local-project"
        ? Boolean(projectScriptPath.trim())
        : Boolean(adHocCommand.trim()))

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!canSubmit) return

    const operation: Operation = {
      id: `op-${Date.now()}`,
      name: name.trim(),
      category,
      description:
        description.trim() ||
        (source === "script-library"
          ? "Registered from Script Library."
          : source === "local-project"
            ? `Local project script at ${projectScriptPath.trim()}.`
            : adHocKind === "command"
              ? `Ad hoc command: ${adHocCommand.trim()}`
              : `Ad hoc ${adHocKind === "python" ? "Python (uv)" : "Shell (.sh)"} script.`),
      source,
      ...(source === "script-library" ? { scriptId } : {}),
      ...(source === "local-project"
        ? {
            projectScriptPath: projectScriptPath.trim(),
            projectRuntime,
          }
        : {}),
      ...(source === "ad-hoc"
        ? {
            adHocKind,
            adHocCommand: adHocCommand.trim(),
          }
        : {}),
      ownerRepo: repoOnly ? context.repoName : undefined,
      mode,
      destructive,
      args: buildOperationArgs(draftArgs),
      presets: [],
    }

    onRegister(operation)
    handleClose()
  }

  return (
    <Dialog
      open={open}
      onClose={(_event, reason) => {
        if (reason === "backdropClick") return
        handleClose()
      }}
      maxWidth="sm"
      fullWidth
    >
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ pb: 1 }}>
          Register Script / Operation
          <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
            Target context: {context.repoName} ({context.path})
          </Typography>
        </DialogTitle>

        <DialogContent dividers>
          <Stack spacing={2}>
            <SourceFields
              source={source}
              scripts={scripts}
              scriptLibraryPath={scriptLibraryPath}
              scriptId={scriptId}
              projectScriptPath={projectScriptPath}
              projectRuntime={projectRuntime}
              adHocKind={adHocKind}
              adHocCommand={adHocCommand}
              onSourceChange={setSource}
              onScriptIdChange={setScriptId}
              onProjectScriptPathChange={setProjectScriptPath}
              onProjectRuntimeChange={setProjectRuntime}
              onAdHocKindChange={setAdHocKind}
              onAdHocCommandChange={setAdHocCommand}
            />

            <Divider />

            <OperationDetailsForm
              repoName={context.repoName}
              name={name}
              category={category}
              description={description}
              mode={mode}
              repoOnly={repoOnly}
              destructive={destructive}
              draftArgs={draftArgs}
              onNameChange={setName}
              onCategoryChange={setCategory}
              onDescriptionChange={setDescription}
              onModeChange={setMode}
              onRepoOnlyChange={setRepoOnly}
              onDestructiveChange={setDestructive}
              onAddDraftArg={addDraftArg}
              onUpdateDraftArg={updateDraftArg}
              onRemoveDraftArg={removeDraftArg}
            />
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5 }}>
          <Button onClick={handleClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!canSubmit}>
            Register Operation
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  )
}
