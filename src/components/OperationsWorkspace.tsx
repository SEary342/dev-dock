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
import AddIcon from "@mui/icons-material/Add"
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome"
import AutorenewIcon from "@mui/icons-material/Autorenew"
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircle"
import CodeIcon from "@mui/icons-material/Code"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import ErrorOutlineIcon from "@mui/icons-material/Error"
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import SearchIcon from "@mui/icons-material/Search"
import StopIcon from "@mui/icons-material/Stop"
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined"
import TerminalOutlinedIcon from "@mui/icons-material/TerminalOutlined"
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined"
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined"
import WarningAmberIcon from "@mui/icons-material/WarningAmber"
import {
  discoveryOriginLabels,
  dynamicProviders,
  operationSourceLabels,
  type DiscoveryOrigin,
  type LibraryScript,
  type Operation,
  type OperationArg,
  type OperationArgValue,
  type RunStatus,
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
  onOpenRegisterDialog: () => void
  onRemoveOperation: (operationId: string) => void
  onToggleHidden: (operationId: string) => void
}

function getSourceBadgeText(op: Operation): string {
  if (op.source === "discovered" && op.discoveredFrom) {
    return discoveryOriginLabels[op.discoveredFrom]
  }
  return operationSourceLabels[op.source]
}

function formatDiscoveredCommand(
  origin: DiscoveryOrigin | undefined,
  taskName: string | undefined,
  uvBinary: string,
): string {
  const task = taskName || "default"
  switch (origin) {
    case "package-json":
      return `npm run ${task}`
    case "pyproject-poe":
      return `${uvBinary} run poe ${task}`
    case "pyproject-nox":
      return `${uvBinary} run nox -s ${task}`
    case "pyproject-taskipy":
      return `${uvBinary} run task ${task}`
    case "makefile":
      return `make ${task}`
    case "justfile":
      return `just ${task}`
    default:
      return task
  }
}

function getRunStatusLabel(status: RunStatus): string {
  switch (status) {
    case "success":
      return "Succeeded"
    case "failed":
      return "Failed"
    case "running":
      return "Running"
    case "stopped":
      return "Stopped"
  }
}

function getRunStatusColor(status: RunStatus): "success" | "error" | "info" | "default" {
  switch (status) {
    case "success":
      return "success"
    case "failed":
      return "error"
    case "running":
      return "info"
    case "stopped":
      return "default"
  }
}

function getRunStatusTextColor(status: RunStatus): string {
  switch (status) {
    case "success":
      return "success.main"
    case "failed":
      return "error.main"
    case "running":
      return "info.main"
    case "stopped":
      return "text.disabled"
  }
}

function getRunStatusIcon(status: RunStatus) {
  switch (status) {
    case "success":
      return <CheckCircleOutlineIcon fontSize="small" />
    case "failed":
      return <ErrorOutlineIcon fontSize="small" />
    case "running":
      return <AutorenewIcon fontSize="small" />
    case "stopped":
      return <StopCircleOutlinedIcon fontSize="small" />
  }
}

function formatRunTimestamp(timestamp: string, compact = false): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return "Unknown time"
  return date.toLocaleString(
    undefined,
    compact
      ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
      : undefined,
  )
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

  let prefix = ""
  if (operation.source === "script-library") {
    const scriptPath = script
      ? `${scriptLibraryPath}/${script.relativePath}`
      : `${scriptLibraryPath}/${operation.scriptId ?? "script"}`
    prefix =
      script?.runtime === "uv"
        ? `${uvBinary} run ${scriptPath}`
        : script?.runtime === "node"
          ? `node ${scriptPath}`
          : scriptPath
  } else if (operation.source === "discovered") {
    prefix = formatDiscoveredCommand(
      operation.discoveredFrom,
      operation.discoveredTaskName,
      uvBinary,
    )
  } else if (operation.source === "local-project") {
    const path = operation.projectScriptPath ?? "./script.sh"
    const rt = operation.projectRuntime ?? "bash"
    prefix =
      rt === "uv"
        ? `${uvBinary} run ${path}`
        : rt === "node"
          ? `node ${path}`
          : rt === "bash"
            ? `bash ${path}`
            : path
  } else {
    const kind = operation.adHocKind ?? "command"
    const raw = operation.adHocCommand ?? ""
    if (kind === "command") {
      prefix = raw.trim() || "echo"
    } else if (kind === "python") {
      const firstLine = raw.split("\n")[0]?.trim() || "..."
      prefix = `${uvBinary} run - <<'PY' (${firstLine})`
    } else {
      const firstLine = raw.split("\n")[0]?.trim() || "..."
      prefix = `bash -lc "${firstLine.replace(/"/g, '\\"')}"`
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
  onOpenRegisterDialog,
  onRemoveOperation,
  onToggleHidden,
}: OperationsWorkspaceProps) {
  const [selectedOpId, setSelectedOpId] = useState(operations[0]?.id ?? "")
  const [opQuery, setOpQuery] = useState("")
  const [showHidden, setShowHidden] = useState(false)
  const [argValuesByOp, setArgValuesByOp] = useState<
    Record<string, Record<string, OperationArgValue>>
  >({})
  const [activePresetByOp, setActivePresetByOp] = useState<Record<string, string>>({})
  const [refreshingProvider, setRefreshingProvider] = useState<string | null>(null)
  const [confirmOp, setConfirmOp] = useState<Operation | null>(null)

  const repoOperations = useMemo(
    () => operations.filter((op) => !op.ownerRepo || op.ownerRepo === context.repoName),
    [context.repoName, operations],
  )

  const hiddenCount = useMemo(
    () => repoOperations.filter((op) => op.hidden).length,
    [repoOperations],
  )

  const lastRunByOperation = useMemo(() => {
    const latestRuns = new Map<string, TerminalRun>()
    for (const run of runs) {
      if (!run.operationId) continue
      const current = latestRuns.get(run.operationId)
      if (!current || Date.parse(run.startedAt) > Date.parse(current.startedAt)) {
        latestRuns.set(run.operationId, run)
      }
    }
    return latestRuns
  }, [runs])

  const filteredOps = useMemo(() => {
    const q = opQuery.trim().toLowerCase()
    return repoOperations.filter((op) => {
      if (!showHidden && op.hidden) return false
      if (!q) return true
      return (
        op.name.toLowerCase().includes(q) ||
        op.category.toLowerCase().includes(q) ||
        getSourceBadgeText(op).toLowerCase().includes(q) ||
        op.description.toLowerCase().includes(q)
      )
    })
  }, [opQuery, repoOperations, showHidden])

  const selectedOp = filteredOps.find((op) => op.id === selectedOpId) ?? filteredOps[0] ?? null
  const selectedLastRun = selectedOp ? lastRunByOperation.get(selectedOp.id) : undefined

  const currentValues = selectedOp
    ? (argValuesByOp[selectedOp.id] ?? buildArgDefaults(selectedOp))
    : {}

  const script =
    selectedOp?.source === "script-library"
      ? scripts.find((item) => item.id === selectedOp.scriptId)
      : undefined

  const commandPreview = selectedOp
    ? formatCommandPreview(selectedOp, script, scriptLibraryPath, uvBinary, currentValues)
    : ""

  const activeRunForOp = selectedOp
    ? runs.find(
        (run) =>
          run.contextId === context.id &&
          run.operationId === selectedOp.id &&
          run.status === "running",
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
    const opScript =
      op.source === "script-library" ? scripts.find((item) => item.id === op.scriptId) : undefined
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
          width: 272,
          flexShrink: 0,
          borderRight: 1,
          borderColor: "divider",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <Box sx={{ p: 1.25, borderBottom: 1, borderColor: "divider" }}>
          <Box sx={{ display: "flex", gap: 0.75, alignItems: "center" }}>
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
            <Tooltip title={`Register script or command in ${context.repoName}`}>
              <Button
                size="small"
                variant="outlined"
                onClick={onOpenRegisterDialog}
                sx={{ minWidth: 0, px: 1, height: 32, flexShrink: 0 }}
                aria-label="Register script or operation"
              >
                <AddIcon fontSize="small" />
              </Button>
            </Tooltip>
          </Box>
          {hiddenCount > 0 && (
            <Box
              sx={{
                mt: 0.75,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Chip
                icon={
                  showHidden ? (
                    <VisibilityOutlinedIcon sx={{ fontSize: "14px !important" }} />
                  ) : (
                    <VisibilityOffOutlinedIcon sx={{ fontSize: "14px !important" }} />
                  )
                }
                label={showHidden ? `Showing ${hiddenCount} hidden` : `${hiddenCount} hidden`}
                variant={showHidden ? "filled" : "outlined"}
                color={showHidden ? "info" : "default"}
                onClick={() => setShowHidden((prev) => !prev)}
                sx={{ cursor: "pointer" }}
              />
            </Box>
          )}
        </Box>

        <List dense sx={{ flex: 1, overflow: "auto", p: 0.75 }}>
          {filteredOps.map((op) => {
            const lastRun = lastRunByOperation.get(op.id)
            const opRunning = runs.some(
              (run) =>
                run.contextId === context.id &&
                run.operationId === op.id &&
                run.status === "running",
            )
            return (
              <ListItem
                key={op.id}
                disablePadding
                sx={{ mb: 0.25, opacity: op.hidden ? 0.55 : 1 }}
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
                        {lastRun && (
                          <Tooltip
                            title={`Last run: ${getRunStatusLabel(lastRun.status)} at ${formatRunTimestamp(lastRun.startedAt)}`}
                          >
                            <Box
                              component="span"
                              aria-label={`Last run: ${getRunStatusLabel(lastRun.status)}`}
                              sx={{ display: "inline-flex", color: getRunStatusTextColor(lastRun.status) }}
                            >
                              {getRunStatusIcon(lastRun.status)}
                            </Box>
                          </Tooltip>
                        )}
                      </Box>
                    }
                    secondary={`${getSourceBadgeText(op)}${op.hidden ? " • hidden" : ""}${
                      lastRun
                        ? ` • Last run: ${getRunStatusLabel(lastRun.status)} · ${formatRunTimestamp(lastRun.startedAt, true)}`
                        : ""
                    }`}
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
                  <Chip
                    label={getSourceBadgeText(selectedOp)}
                    color={selectedOp.source === "script-library" ? "default" : "info"}
                    variant="outlined"
                  />
                  {selectedOp.hidden && <Chip label="Hidden" variant="outlined" />}
                  {selectedOp.destructive && (
                    <Chip label="Modifies state" color="warning" variant="outlined" />
                  )}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {selectedOp.description}
                </Typography>

                {/* Source descriptor chip */}
                {selectedOp.source === "script-library" && script && (
                  <Chip
                    icon={<CodeIcon sx={{ fontSize: "14px !important" }} />}
                    label={`${script.runtime} • ${script.relativePath}`}
                    variant="outlined"
                    onClick={() => onInspectScript(script.id)}
                    sx={{ mt: 1, fontFamily: "monospace", cursor: "pointer" }}
                  />
                )}
                {selectedOp.source === "discovered" && (
                  <Chip
                    icon={<AutoAwesomeIcon sx={{ fontSize: "14px !important" }} />}
                    label={`${selectedOp.discoveredConfigFile ?? "manifest"} • task "${selectedOp.discoveredTaskName ?? ""}"`}
                    variant="outlined"
                    sx={{ mt: 1, fontFamily: "monospace" }}
                  />
                )}
                {selectedOp.source === "local-project" && (
                  <Chip
                    icon={<FolderOpenOutlinedIcon sx={{ fontSize: "14px !important" }} />}
                    label={`${selectedOp.projectRuntime ?? "bash"} • ${selectedOp.projectScriptPath}`}
                    variant="outlined"
                    sx={{ mt: 1, fontFamily: "monospace" }}
                  />
                )}
                {selectedOp.source === "ad-hoc" && (
                  <Chip
                    icon={<TerminalOutlinedIcon sx={{ fontSize: "14px !important" }} />}
                    label={
                      selectedOp.adHocKind === "command"
                        ? "Ad hoc command"
                        : selectedOp.adHocKind === "python"
                          ? "Ad hoc Python (uv)"
                          : "Ad hoc Shell (.sh)"
                    }
                    variant="outlined"
                    sx={{ mt: 1, fontFamily: "monospace" }}
                  />
                )}
              </Box>

              <Box sx={{ flexShrink: 0, display: "flex", gap: 1, alignItems: "center" }}>
                {selectedOp.source === "discovered" && (
                  <Tooltip
                    title={
                      selectedOp.hidden
                        ? "Show discovered task in list"
                        : "Hide discovered task from list"
                    }
                  >
                    <IconButton
                      size="small"
                      aria-label={
                        selectedOp.hidden ? "Show discovered task" : "Hide discovered task"
                      }
                      onClick={() => onToggleHidden(selectedOp.id)}
                    >
                      {selectedOp.hidden ? (
                        <VisibilityOutlinedIcon fontSize="small" />
                      ) : (
                        <VisibilityOffOutlinedIcon fontSize="small" />
                      )}
                    </IconButton>
                  </Tooltip>
                )}
                {selectedOp.ownerRepo && selectedOp.source !== "discovered" && (
                  <Tooltip title="Unregister repo operation">
                    <IconButton
                      size="small"
                      aria-label={`Unregister ${selectedOp.name}`}
                      onClick={() => onRemoveOperation(selectedOp.id)}
                    >
                      <DeleteOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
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

            <Paper
              variant="outlined"
              sx={{
                p: 1.25,
                display: "flex",
                alignItems: "center",
                gap: 1,
                flexWrap: "wrap",
              }}
            >
              <Typography variant="overline" color="text.secondary">
                Last run
              </Typography>
              {selectedLastRun ? (
                <>
                  <Chip
                    size="small"
                    icon={getRunStatusIcon(selectedLastRun.status)}
                    label={getRunStatusLabel(selectedLastRun.status)}
                    color={getRunStatusColor(selectedLastRun.status)}
                    variant="outlined"
                  />
                  <Typography variant="body2">
                    {formatRunTimestamp(selectedLastRun.startedAt)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    in {selectedLastRun.contextLabel}
                  </Typography>
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  Never run
                </Typography>
              )}
            </Paper>

            {selectedOp.destructive && (
              <Alert severity="warning" variant="outlined" sx={{ py: 0.5 }}>
                This operation may modify Git or workspace state. Review arguments before running.
              </Alert>
            )}

            {/* Ad hoc Python/Shell script body preview */}
            {selectedOp.source === "ad-hoc" &&
              selectedOp.adHocKind !== "command" &&
              selectedOp.adHocCommand && (
                <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "#090c10" }}>
                  <Typography
                    variant="overline"
                    color="text.secondary"
                    sx={{ display: "block", mb: 0.5 }}
                  >
                    {selectedOp.adHocKind === "python" ? "Ad Hoc Python Body" : "Ad Hoc Shell Body"}
                  </Typography>
                  <Box
                    component="pre"
                    sx={{
                      m: 0,
                      fontFamily:
                        "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                      fontSize: "0.78rem",
                      color: "#cbd5e1",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {selectedOp.adHocCommand}
                  </Box>
                </Paper>
              )}

            {/* Presets & Arguments */}
            {(selectedOp.args.length > 0 || selectedOp.presets.length > 0) && (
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
                    {selectedOp.presets.length > 0 ? (
                      selectedOp.presets.map((preset) => {
                        const selected =
                          (activePresetByOp[selectedOp.id] ?? selectedOp.presets[0]?.id) ===
                          preset.id
                        return (
                          <Chip
                            key={preset.id}
                            label={preset.name}
                            color={selected ? "primary" : "default"}
                            variant={selected ? "filled" : "outlined"}
                            onClick={() => applyPreset(selectedOp, preset.id)}
                          />
                        )
                      })
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        None saved
                      </Typography>
                    )}
                  </Box>
                  <Button
                    size="small"
                    startIcon={<RestartAltIcon fontSize="small" />}
                    onClick={() => resetArgs(selectedOp)}
                  >
                    Reset
                  </Button>
                </Box>

                {selectedOp.args.length > 0 && (
                  <>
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
                  </>
                )}
              </Paper>
            )}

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
                const opScript =
                  confirmOp.source === "script-library"
                    ? scripts.find((item) => item.id === confirmOp.scriptId)
                    : undefined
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
