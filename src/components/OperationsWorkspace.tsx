import { useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import AutorenewIcon from "@mui/icons-material/Autorenew"
import CodeIcon from "@mui/icons-material/Code"
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import SearchIcon from "@mui/icons-material/Search"
import StopIcon from "@mui/icons-material/Stop"
import WarningAmberIcon from "@mui/icons-material/WarningAmber"
import {
  dynamicProviders,
  type LibraryScript,
  type Operation,
  type OperationArg,
  type OperationArgValue,
  type TerminalRun,
  type WorkingContext,
} from "../workbenchData"

type OperationsWorkspaceProps = {
  context: WorkingContext
  operations: Operation[]
  scripts: LibraryScript[]
  scriptLibraryPath: string
  uvBinary: string
  confirmModifyingOps: boolean
  runs: TerminalRun[]
  onRunOperation: (
    operation: Operation,
    values: Record<string, OperationArgValue>,
    command: string,
  ) => void
  onStopRun: (runId: string) => void
  onInspectScript: (scriptId: string) => void
}

function buildArgDefaults(operation: Operation): Record<string, OperationArgValue> {
  const defaults: Record<string, OperationArgValue> = {}
  for (const arg of operation.args) {
    defaults[arg.key] = arg.defaultValue
  }
  return defaults
}

function formatCommandPreview(
  operation: Operation,
  script: LibraryScript | undefined,
  scriptLibraryPath: string,
  uvBinary: string,
  values: Record<string, OperationArgValue>,
): string {
  const scriptPath = script
    ? `${scriptLibraryPath}/${script.relativePath}`
    : `${scriptLibraryPath}/${operation.scriptId}`
  const prefix =
    script?.runtime === "uv"
      ? `${uvBinary} run ${scriptPath}`
      : script?.runtime === "node"
        ? `node ${scriptPath}`
        : scriptPath

  const argParts: string[] = []
  for (const arg of operation.args) {
    const val = values[arg.key]
    if (arg.type === "boolean") {
      if (val === true) argParts.push(arg.flag)
    } else if (val !== "" && val !== undefined) {
      const str = String(val)
      argParts.push(str.includes(" ") ? `${arg.flag} "${str}"` : `${arg.flag} ${str}`)
    }
  }
  return [prefix, ...argParts].join(" ")
}

export function OperationsWorkspace({
  context,
  operations,
  scripts,
  scriptLibraryPath,
  uvBinary,
  confirmModifyingOps,
  runs,
  onRunOperation,
  onStopRun,
  onInspectScript,
}: OperationsWorkspaceProps) {
  const [selectedOpId, setSelectedOpId] = useState(operations[0]?.id ?? "")
  const [opQuery, setOpQuery] = useState("")
  const [argValuesByOp, setArgValuesByOp] = useState<
    Record<string, Record<string, OperationArgValue>>
  >({})
  const [activePresetByOp, setActivePresetByOp] = useState<Record<string, string>>({})
  const [refreshingProvider, setRefreshingProvider] = useState<string | null>(null)
  const [confirmOp, setConfirmOp] = useState<Operation | null>(null)

  const filteredOps = useMemo(() => {
    const q = opQuery.trim().toLowerCase()
    if (!q) return operations
    return operations.filter(
      (op) =>
        op.name.toLowerCase().includes(q) ||
        op.category.toLowerCase().includes(q) ||
        op.description.toLowerCase().includes(q),
    )
  }, [opQuery, operations])

  const selectedOp =
    operations.find((op) => op.id === selectedOpId) ?? filteredOps[0] ?? operations[0] ?? null

  const currentValues = selectedOp
    ? (argValuesByOp[selectedOp.id] ?? buildArgDefaults(selectedOp))
    : {}

  const script = selectedOp ? scripts.find((item) => item.id === selectedOp.scriptId) : undefined
  const commandPreview = selectedOp
    ? formatCommandPreview(selectedOp, script, scriptLibraryPath, uvBinary, currentValues)
    : ""

  const activeRunForOp = selectedOp
    ? runs.find(
        (run) =>
          run.contextId === context.id && run.title === selectedOp.name && run.status === "running",
      )
    : undefined

  const setArgValue = (opId: string, key: string, value: OperationArgValue) => {
    const base =
      argValuesByOp[opId] ??
      (selectedOp ? buildArgDefaults(selectedOp) : ({} as Record<string, OperationArgValue>))
    setArgValuesByOp((prev) => ({
      ...prev,
      [opId]: { ...base, [key]: value },
    }))
    setActivePresetByOp((prev) => ({ ...prev, [opId]: "" }))
  }

  const applyPreset = (op: Operation, presetId: string) => {
    const preset = op.presets.find((item) => item.id === presetId)
    if (!preset) return
    setArgValuesByOp((prev) => ({
      ...prev,
      [op.id]: { ...buildArgDefaults(op), ...preset.values },
    }))
    setActivePresetByOp((prev) => ({ ...prev, [op.id]: presetId }))
  }

  const resetArgs = (op: Operation) => {
    setArgValuesByOp((prev) => ({
      ...prev,
      [op.id]: buildArgDefaults(op),
    }))
    setActivePresetByOp((prev) => ({
      ...prev,
      [op.id]: op.presets[0]?.id ?? "",
    }))
  }

  const triggerRun = (op: Operation) => {
    const values = argValuesByOp[op.id] ?? buildArgDefaults(op)
    const opScript = scripts.find((item) => item.id === op.scriptId)
    const cmd = formatCommandPreview(op, opScript, scriptLibraryPath, uvBinary, values)
    if (op.destructive && confirmModifyingOps) {
      setConfirmOp(op)
      return
    }
    onRunOperation(op, values, cmd)
  }

  const refreshDynamicChoices = (providerName: string) => {
    setRefreshingProvider(providerName)
    window.setTimeout(() => {
      setRefreshingProvider(null)
    }, 450)
  }

  const renderArgControl = (op: Operation, arg: OperationArg) => {
    const value = currentValues[arg.key] ?? arg.defaultValue

    if (arg.type === "boolean") {
      return (
        <Box key={arg.key} sx={{ py: 0.25 }}>
          <FormControlLabel
            control={
              <Switch
                size="small"
                checked={Boolean(value)}
                onChange={(event) => setArgValue(op.id, arg.key, event.target.checked)}
              />
            }
            label={
              <Box>
                <Typography variant="body2">{arg.label}</Typography>
                {arg.description && (
                  <Typography variant="caption" color="text.secondary">
                    {arg.description}
                  </Typography>
                )}
              </Box>
            }
          />
        </Box>
      )
    }

    if (arg.type === "select") {
      return (
        <TextField
          key={arg.key}
          select
          size="small"
          fullWidth
          label={arg.label}
          value={String(value)}
          onChange={(event) => setArgValue(op.id, arg.key, event.target.value)}
        >
          {(arg.options ?? []).map((option) => (
            <MenuItem key={option} value={option}>
              {option}
            </MenuItem>
          ))}
        </TextField>
      )
    }

    if (arg.type === "dynamic") {
      const choices = (arg.providerName && dynamicProviders[arg.providerName]) || []
      const isRefreshing = refreshingProvider === arg.providerName
      return (
        <Box key={arg.key} sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
          <TextField
            select
            size="small"
            fullWidth
            label={arg.label}
            helperText={arg.description}
            value={String(value)}
            onChange={(event) => setArgValue(op.id, arg.key, event.target.value)}
          >
            {choices.map((choice) => (
              <MenuItem key={choice} value={choice} sx={{ fontFamily: "monospace", fontSize: 13 }}>
                {choice}
              </MenuItem>
            ))}
          </TextField>
          <Tooltip title={`Refresh ${arg.providerName ?? "provider"}`}>
            <IconButton
              size="small"
              aria-label={`Refresh ${arg.label}`}
              onClick={() => arg.providerName && refreshDynamicChoices(arg.providerName)}
              sx={{
                mt: 0.5,
                animation: isRefreshing ? "spin 0.6s linear infinite" : "none",
                "@keyframes spin": {
                  from: { transform: "rotate(0deg)" },
                  to: { transform: "rotate(360deg)" },
                },
              }}
            >
              <AutorenewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )
    }

    if (arg.type === "path") {
      return (
        <TextField
          key={arg.key}
          size="small"
          fullWidth
          label={arg.label}
          value={String(value)}
          onChange={(event) => setArgValue(op.id, arg.key, event.target.value)}
          slotProps={{
            htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <Tooltip title="Browse path (desktop dialog)">
                    <IconButton
                      size="small"
                      edge="end"
                      aria-label={`Select path for ${arg.label}`}
                      onClick={() => setArgValue(op.id, arg.key, `${context.path}/dist`)}
                    >
                      <FolderOpenOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </InputAdornment>
              ),
            },
          }}
        />
      )
    }

    return (
      <TextField
        key={arg.key}
        size="small"
        fullWidth
        type={arg.type === "number" ? "number" : "text"}
        label={arg.label}
        placeholder={arg.placeholder}
        value={value}
        onChange={(event) =>
          setArgValue(
            op.id,
            arg.key,
            arg.type === "number" ? Number(event.target.value) : event.target.value,
          )
        }
      />
    )
  }

  return (
    <Box sx={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
      {/* Operations list */}
      <Box
        sx={{
          width: 264,
          flexShrink: 0,
          borderRight: 1,
          borderColor: "divider",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <Box sx={{ p: 1.25, borderBottom: 1, borderColor: "divider" }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Filter operations..."
            value={opQuery}
            onChange={(event) => setOpQuery(event.target.value)}
            slotProps={{
              htmlInput: { "aria-label": "Filter operations" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" sx={{ color: "text.secondary" }} />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>

        <List dense sx={{ flex: 1, overflow: "auto", p: 0.75 }}>
          {filteredOps.map((op) => {
            const opRunning = runs.some(
              (run) =>
                run.contextId === context.id && run.title === op.name && run.status === "running",
            )
            return (
              <ListItem
                key={op.id}
                disablePadding
                sx={{ mb: 0.25 }}
                secondaryAction={
                  <Tooltip title={opRunning ? "Running" : `Quick run ${op.name}`}>
                    <IconButton
                      size="small"
                      edge="end"
                      color={opRunning ? "info" : "default"}
                      aria-label={`Run ${op.name}`}
                      onClick={(event) => {
                        event.stopPropagation()
                        setSelectedOpId(op.id)
                        triggerRun(op)
                      }}
                    >
                      <PlayArrowIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                }
              >
                <ListItemButton
                  selected={selectedOp?.id === op.id}
                  onClick={() => setSelectedOpId(op.id)}
                  sx={{ py: 0.75, px: 1.25, pr: 4.5 }}
                >
                  <ListItemText
                    primary={
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                          {op.name}
                        </Typography>
                        {op.destructive && (
                          <WarningAmberIcon sx={{ fontSize: 14, color: "warning.main" }} />
                        )}
                      </Box>
                    }
                    secondary={`${op.category} • ${op.mode}`}
                    slotProps={{
                      secondary: { variant: "caption", noWrap: true },
                    }}
                  />
                </ListItemButton>
              </ListItem>
            )
          })}
        </List>
      </Box>

      {/* Operation Inspector & Argument Form */}
      <Box sx={{ flex: 1, minWidth: 0, overflow: "auto", p: 2 }}>
        {selectedOp ? (
          <Stack spacing={2} sx={{ maxWidth: 740 }}>
            {/* Operation header */}
            <Box
              sx={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 2,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <Typography variant="h6">{selectedOp.name}</Typography>
                  <Chip label={selectedOp.category} variant="outlined" />
                  <Chip
                    label={selectedOp.mode === "long-running" ? "Long-running PTY" : "One-shot"}
                    color={selectedOp.mode === "long-running" ? "info" : "default"}
                    variant="outlined"
                  />
                  {selectedOp.destructive && (
                    <Chip label="Modifies state" color="warning" variant="outlined" />
                  )}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {selectedOp.description}
                </Typography>
                {script && (
                  <Chip
                    icon={<CodeIcon sx={{ fontSize: "14px !important" }} />}
                    label={`${script.runtime} • ${script.relativePath}`}
                    variant="outlined"
                    onClick={() => onInspectScript(script.id)}
                    sx={{ mt: 1, fontFamily: "monospace", cursor: "pointer" }}
                  />
                )}
              </Box>

              <Box sx={{ flexShrink: 0, display: "flex", gap: 1 }}>
                {activeRunForOp ? (
                  <Button
                    variant="contained"
                    color="error"
                    startIcon={<StopIcon fontSize="small" />}
                    onClick={() => onStopRun(activeRunForOp.id)}
                  >
                    Stop
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    color={selectedOp.destructive ? "warning" : "primary"}
                    startIcon={<PlayArrowIcon fontSize="small" />}
                    onClick={() => triggerRun(selectedOp)}
                  >
                    Run in {context.label}
                  </Button>
                )}
              </Box>
            </Box>

            {selectedOp.destructive && (
              <Alert severity="warning" variant="outlined" sx={{ py: 0.5 }}>
                This operation may modify Git or workspace state. Review arguments before running.
              </Alert>
            )}

            {/* Presets & Arguments */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                  mb: 1.5,
                  flexWrap: "wrap",
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                  <Typography variant="overline" color="text.secondary" sx={{ mr: 0.5 }}>
                    Presets
                  </Typography>
                  {selectedOp.presets.map((preset) => {
                    const selected =
                      (activePresetByOp[selectedOp.id] ?? selectedOp.presets[0]?.id) === preset.id
                    return (
                      <Chip
                        key={preset.id}
                        label={preset.name}
                        color={selected ? "primary" : "default"}
                        variant={selected ? "filled" : "outlined"}
                        onClick={() => applyPreset(selectedOp, preset.id)}
                      />
                    )
                  })}
                </Box>
                <Button
                  size="small"
                  startIcon={<RestartAltIcon fontSize="small" />}
                  onClick={() => resetArgs(selectedOp)}
                >
                  Reset
                </Button>
              </Box>

              <Divider sx={{ mb: 2 }} />

              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
                  gap: 1.75,
                  alignItems: "start",
                }}
              >
                {selectedOp.args.map((arg) => renderArgControl(selectedOp, arg))}
              </Box>
            </Paper>

            {/* Command Preview */}
            <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "#090c10" }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  mb: 0.5,
                }}
              >
                <Typography variant="overline" color="text.secondary">
                  Invocation Preview
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ fontFamily: "monospace" }}
                >
                  cwd: {context.path}
                </Typography>
              </Box>
              <Typography
                variant="body2"
                sx={{
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: "0.78rem",
                  color: "info.light",
                  wordBreak: "break-all",
                }}
              >
                {commandPreview}
              </Typography>
            </Paper>
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Select an operation to configure and run it.
          </Typography>
        )}
      </Box>

      {/* Confirmation dialog for modifying operations */}
      <Dialog open={Boolean(confirmOp)} onClose={() => setConfirmOp(null)}>
        <DialogTitle>Confirm Modifying Operation</DialogTitle>
        <DialogContent>
          <DialogContentText variant="body2">
            Run <strong>{confirmOp?.name}</strong> inside{" "}
            <Box component="span" sx={{ fontFamily: "monospace" }}>
              {context.path}
            </Box>
            ?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOp(null)}>Cancel</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={() => {
              if (confirmOp) {
                const values = argValuesByOp[confirmOp.id] ?? buildArgDefaults(confirmOp)
                const opScript = scripts.find((item) => item.id === confirmOp.scriptId)
                const cmd = formatCommandPreview(
                  confirmOp,
                  opScript,
                  scriptLibraryPath,
                  uvBinary,
                  values,
                )
                onRunOperation(confirmOp, values, cmd)
              }
              setConfirmOp(null)
            }}
          >
            Confirm & Run
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
