import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material"
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome"
import CodeIcon from "@mui/icons-material/Code"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import StopIcon from "@mui/icons-material/Stop"
import TerminalOutlinedIcon from "@mui/icons-material/TerminalOutlined"
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined"
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined"
import OperationArgumentForm from "./OperationArgumentForm"
import RunStatusIcon from "./RunStatusIcon"
import type { OperationInspectorProps } from "./types"
import {
  formatRunTimestamp,
  getRunStatusColor,
  getRunStatusLabel,
  getSourceBadgeText,
} from "./utils"

export default function OperationInspector({
  operation,
  script,
  context,
  values,
  activePresetId,
  commandPreview,
  lastRun,
  activeRun,
  onSetArgValue,
  onApplyPreset,
  onResetArgs,
  onRun,
  onStopRun,
  onInspectScript,
  onRemoveOperation,
  onToggleHidden,
}: OperationInspectorProps) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, overflow: "auto", p: 2 }}>
      <Stack spacing={2} sx={{ maxWidth: 740 }}>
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
              <Typography variant="h6">{operation.name}</Typography>
              <Chip label={operation.category} variant="outlined" />
              <Chip
                label={operation.mode === "long-running" ? "Long-running PTY" : "One-shot"}
                color={operation.mode === "long-running" ? "info" : "default"}
                variant="outlined"
              />
              <Chip
                label={getSourceBadgeText(operation)}
                color={operation.source === "script-library" ? "default" : "info"}
                variant="outlined"
              />
              {operation.hidden && <Chip label="Hidden" variant="outlined" />}
              {operation.destructive && (
                <Chip label="Modifies state" color="warning" variant="outlined" />
              )}
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {operation.description}
            </Typography>

            {operation.source === "script-library" && script && (
              <Chip
                icon={<CodeIcon sx={{ fontSize: "14px !important" }} />}
                label={`${script.runtime} • ${script.relativePath}`}
                variant="outlined"
                onClick={() => onInspectScript(script.id)}
                sx={{ mt: 1, fontFamily: "monospace", cursor: "pointer" }}
              />
            )}
            {operation.source === "discovered" && (
              <Chip
                icon={<AutoAwesomeIcon sx={{ fontSize: "14px !important" }} />}
                label={`${operation.discoveredConfigFile ?? "manifest"} • task "${operation.discoveredTaskName ?? ""}"`}
                variant="outlined"
                sx={{ mt: 1, fontFamily: "monospace" }}
              />
            )}
            {operation.source === "local-project" && (
              <Chip
                icon={<FolderOpenOutlinedIcon sx={{ fontSize: "14px !important" }} />}
                label={`${operation.projectRuntime ?? "bash"} • ${operation.projectScriptPath}`}
                variant="outlined"
                sx={{ mt: 1, fontFamily: "monospace" }}
              />
            )}
            {operation.source === "ad-hoc" && (
              <Chip
                icon={<TerminalOutlinedIcon sx={{ fontSize: "14px !important" }} />}
                label={
                  operation.adHocKind === "command"
                    ? "Ad hoc command"
                    : operation.adHocKind === "python"
                      ? "Ad hoc Python (uv)"
                      : "Ad hoc Shell (.sh)"
                }
                variant="outlined"
                sx={{ mt: 1, fontFamily: "monospace" }}
              />
            )}
          </Box>

          <Box sx={{ flexShrink: 0, display: "flex", gap: 1, alignItems: "center" }}>
            {operation.source === "discovered" && (
              <Tooltip
                title={
                  operation.hidden
                    ? "Show discovered task in list"
                    : "Hide discovered task from list"
                }
              >
                <IconButton
                  size="small"
                  aria-label={operation.hidden ? "Show discovered task" : "Hide discovered task"}
                  onClick={() => onToggleHidden(operation.id)}
                >
                  {operation.hidden ? (
                    <VisibilityOutlinedIcon fontSize="small" />
                  ) : (
                    <VisibilityOffOutlinedIcon fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>
            )}
            {operation.ownerRepo && operation.source !== "discovered" && (
              <Tooltip title="Unregister repo operation">
                <IconButton
                  size="small"
                  aria-label={`Unregister ${operation.name}`}
                  onClick={() => onRemoveOperation(operation.id)}
                >
                  <DeleteOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
            {activeRun ? (
              <Button
                variant="contained"
                color="error"
                startIcon={<StopIcon fontSize="small" />}
                onClick={() => onStopRun(activeRun.id)}
              >
                Stop
              </Button>
            ) : (
              <Button
                variant="contained"
                color={operation.destructive ? "warning" : "primary"}
                startIcon={<PlayArrowIcon fontSize="small" />}
                onClick={onRun}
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
          {lastRun ? (
            <>
              <Chip
                size="small"
                icon={<RunStatusIcon status={lastRun.status} />}
                label={getRunStatusLabel(lastRun.status)}
                color={getRunStatusColor(lastRun.status)}
                variant="outlined"
              />
              <Typography variant="body2">{formatRunTimestamp(lastRun.startedAt)}</Typography>
              <Typography variant="caption" color="text.secondary">
                in {lastRun.contextLabel}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Never run
            </Typography>
          )}
        </Paper>

        {operation.destructive && (
          <Alert severity="warning" variant="outlined" sx={{ py: 0.5 }}>
            This operation may modify Git or workspace state. Review arguments before running.
          </Alert>
        )}

        {operation.source === "ad-hoc" &&
          operation.adHocKind !== "command" &&
          operation.adHocCommand && (
            <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "#090c10" }}>
              <Typography
                variant="overline"
                color="text.secondary"
                sx={{ display: "block", mb: 0.5 }}
              >
                {operation.adHocKind === "python" ? "Ad Hoc Python Body" : "Ad Hoc Shell Body"}
              </Typography>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: "0.78rem",
                  color: "#cbd5e1",
                  whiteSpace: "pre-wrap",
                }}
              >
                {operation.adHocCommand}
              </Box>
            </Paper>
          )}

        <OperationArgumentForm
          operation={operation}
          values={values}
          contextPath={context.path}
          activePresetId={activePresetId}
          onSetValue={onSetArgValue}
          onApplyPreset={onApplyPreset}
          onReset={onResetArgs}
        />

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
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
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
    </Box>
  )
}
