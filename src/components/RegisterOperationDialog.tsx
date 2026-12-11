import { useEffect, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import type {
  AdHocKind,
  LibraryScript,
  Operation,
  OperationArg,
  OperationCategory,
  ScriptRuntime,
  WorkingContext,
} from "../workbenchData"

type RegistrableSource = "script-library" | "local-project" | "ad-hoc"

type RegisterOperationDialogProps = {
  open: boolean
  onClose: () => void
  context: WorkingContext
  scripts: LibraryScript[]
  scriptLibraryPath: string
  initialAdHocCommand?: string
  onRegister: (operation: Operation) => void
}

const categories: OperationCategory[] = ["Quality", "Dev", "Build", "Containers", "Maintenance"]

type DraftArg = {
  label: string
  flag: string
  type: "text" | "boolean" | "number"
  defaultValue: string
}

const defaultCodeByKind: Record<AdHocKind, string> = {
  command: "npm run test",
  python: 'import os\nprint("Running in", os.getcwd())',
  shell: "#!/usr/bin/env bash\nset -euo pipefail\npwd",
}

export function RegisterOperationDialog({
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

  // Source-specific fields
  const [scriptId, setScriptId] = useState(scripts[0]?.id ?? "")
  const [projectScriptPath, setProjectScriptPath] = useState("./scripts/task.sh")
  const [projectRuntime, setProjectRuntime] = useState<ScriptRuntime | "executable">("bash")
  const [adHocKind, setAdHocKind] = useState<AdHocKind>("command")
  const [adHocCommand, setAdHocCommand] = useState(defaultCodeByKind.command)

  // Optional arguments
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

    const args: OperationArg[] = draftArgs
      .filter((item) => item.label.trim() && item.flag.trim())
      .map((item, idx) => ({
        key: `arg_${idx}_${item.label
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")}`,
        label: item.label.trim(),
        flag: item.flag.trim(),
        type: item.type,
        defaultValue:
          item.type === "boolean"
            ? item.defaultValue === "true"
            : item.type === "number"
              ? Number(item.defaultValue) || 0
              : item.defaultValue,
      }))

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
      args,
      presets: [],
    }

    onRegister(operation)
    handleClose()
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ pb: 1 }}>
          Register Script / Operation
          <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
            Target context: {context.repoName} ({context.path})
          </Typography>
        </DialogTitle>

        <DialogContent dividers>
          <Stack spacing={2}>
            <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
              <Tabs
                value={source}
                onChange={(_, value: RegistrableSource) => setSource(value)}
                variant="fullWidth"
              >
                <Tab value="script-library" label="Script Library" />
                <Tab value="local-project" label="Local Project Script" />
                <Tab value="ad-hoc" label="Ad Hoc Command / Script" />
              </Tabs>
            </Box>

            {source === "script-library" && (
              <TextField
                select
                size="small"
                fullWidth
                label="Script from Library"
                helperText={`Stored under ${scriptLibraryPath}`}
                value={scriptId}
                onChange={(event) => setScriptId(event.target.value)}
              >
                {scripts.map((script) => (
                  <MenuItem key={script.id} value={script.id}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                        {script.relativePath}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        ({script.runtime})
                      </Typography>
                    </Box>
                  </MenuItem>
                ))}
              </TextField>
            )}

            {source === "local-project" && (
              <Stack spacing={1.5}>
                <Alert severity="info" variant="outlined" sx={{ py: 0.5 }}>
                  Local project scripts live inside the repository and are treated as executable
                  code. Registration metadata is saved only in user-level DevDock config.
                </Alert>
                <Box sx={{ display: "flex", gap: 1.5 }}>
                  <TextField
                    size="small"
                    fullWidth
                    label="Path in Repository"
                    placeholder="./scripts/bootstrap.sh"
                    value={projectScriptPath}
                    onChange={(event) => setProjectScriptPath(event.target.value)}
                    slotProps={{
                      htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
                    }}
                  />
                  <TextField
                    select
                    size="small"
                    label="Runtime"
                    value={projectRuntime}
                    onChange={(event) =>
                      setProjectRuntime(event.target.value as ScriptRuntime | "executable")
                    }
                    sx={{ width: 150, flexShrink: 0 }}
                  >
                    <MenuItem value="bash">Shell (.sh)</MenuItem>
                    <MenuItem value="uv">Python (uv)</MenuItem>
                    <MenuItem value="node">Node</MenuItem>
                    <MenuItem value="executable">Executable</MenuItem>
                  </TextField>
                </Box>
              </Stack>
            )}

            {source === "ad-hoc" && (
              <Stack spacing={1.5}>
                <TextField
                  select
                  size="small"
                  label="Ad Hoc Kind"
                  value={adHocKind}
                  onChange={(event) => {
                    const next = event.target.value as AdHocKind
                    setAdHocKind(next)
                    if (Object.values(defaultCodeByKind).includes(adHocCommand)) {
                      setAdHocCommand(defaultCodeByKind[next])
                    }
                  }}
                >
                  <MenuItem value="command">Command (e.g. npm run test, cargo check)</MenuItem>
                  <MenuItem value="python">Python Script (uv run)</MenuItem>
                  <MenuItem value="shell">Shell Script (bash)</MenuItem>
                </TextField>
                {adHocKind === "command" ? (
                  <TextField
                    size="small"
                    fullWidth
                    label="Command"
                    placeholder="npm run test"
                    helperText="Executed inside the selected project or worktree working directory."
                    value={adHocCommand}
                    onChange={(event) => setAdHocCommand(event.target.value)}
                    slotProps={{
                      htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
                    }}
                  />
                ) : (
                  <TextField
                    size="small"
                    fullWidth
                    multiline
                    minRows={4}
                    label={adHocKind === "python" ? "Python Script (.py)" : "Shell Script (.sh)"}
                    value={adHocCommand}
                    onChange={(event) => setAdHocCommand(event.target.value)}
                    slotProps={{
                      htmlInput: {
                        style: { fontFamily: "monospace", fontSize: 12, lineHeight: 1.5 },
                      },
                    }}
                  />
                )}
              </Stack>
            )}

            <Divider />

            {/* Common operation fields */}
            <Box sx={{ display: "flex", gap: 1.5 }}>
              <TextField
                size="small"
                fullWidth
                required
                label="Operation Name"
                placeholder="e.g. Run Test Suite"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <TextField
                select
                size="small"
                label="Category"
                value={category}
                onChange={(event) => setCategory(event.target.value as OperationCategory)}
                sx={{ width: 150, flexShrink: 0 }}
              >
                {categories.map((cat) => (
                  <MenuItem key={cat} value={cat}>
                    {cat}
                  </MenuItem>
                ))}
              </TextField>
            </Box>

            <TextField
              size="small"
              fullWidth
              label="Description"
              placeholder="What does this command or script do?"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
              <TextField
                select
                size="small"
                label="Lifecycle"
                value={mode}
                onChange={(event) => setMode(event.target.value as "one-shot" | "long-running")}
                sx={{ width: 170 }}
              >
                <MenuItem value="one-shot">One-shot</MenuItem>
                <MenuItem value="long-running">Long-running PTY</MenuItem>
              </TextField>

              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={repoOnly}
                    onChange={(event) => setRepoOnly(event.target.checked)}
                  />
                }
                label={<Typography variant="body2">Only for {context.repoName}</Typography>}
              />

              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={destructive}
                    onChange={(event) => setDestructive(event.target.checked)}
                  />
                }
                label={<Typography variant="body2">Modifies state</Typography>}
              />
            </Box>

            {/* Optional CLI arguments */}
            <Box>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  mb: 0.75,
                }}
              >
                <Typography variant="overline" color="text.secondary">
                  Typed Arguments ({draftArgs.length})
                </Typography>
                <Button size="small" startIcon={<AddIcon fontSize="small" />} onClick={addDraftArg}>
                  Add Argument
                </Button>
              </Box>
              {draftArgs.length > 0 && (
                <Stack spacing={1}>
                  {draftArgs.map((arg, index) => (
                    <Box key={index} sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                      <TextField
                        size="small"
                        placeholder="Label"
                        value={arg.label}
                        onChange={(event) => updateDraftArg(index, { label: event.target.value })}
                        sx={{ flex: 1 }}
                      />
                      <TextField
                        size="small"
                        placeholder="--flag"
                        value={arg.flag}
                        onChange={(event) => updateDraftArg(index, { flag: event.target.value })}
                        sx={{ width: 100 }}
                        slotProps={{
                          htmlInput: { style: { fontFamily: "monospace", fontSize: 12 } },
                        }}
                      />
                      <TextField
                        select
                        size="small"
                        value={arg.type}
                        onChange={(event) =>
                          updateDraftArg(index, {
                            type: event.target.value as "text" | "boolean" | "number",
                          })
                        }
                        sx={{ width: 105 }}
                      >
                        <MenuItem value="text">Text</MenuItem>
                        <MenuItem value="number">Number</MenuItem>
                        <MenuItem value="boolean">Bool</MenuItem>
                      </TextField>
                      <IconButton
                        size="small"
                        aria-label="Remove argument"
                        onClick={() => removeDraftArg(index)}
                      >
                        <DeleteOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                </Stack>
              )}
            </Box>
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
