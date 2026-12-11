import { useState } from "react"
import {
  Box,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import CloseIcon from "@mui/icons-material/Close"
import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import OpenInFullIcon from "@mui/icons-material/OpenInFull"
import CloseFullscreenIcon from "@mui/icons-material/CloseFullscreen"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import StopIcon from "@mui/icons-material/Stop"
import TerminalOutlinedIcon from "@mui/icons-material/TerminalOutlined"
import type { RunStatus, TerminalRun, WorkingContext } from "../workbenchData"

type PtyDrawerProps = {
  open: boolean
  onToggleOpen: () => void
  runs: TerminalRun[]
  activeRunId: string
  onSelectRun: (runId: string) => void
  onStopRun: (runId: string) => void
  onClearRun: (runId: string) => void
  onCloseRun: (runId: string) => void
  activeContext: WorkingContext
  onRunAdHoc: (command: string) => void
}

const statusColorMap: Record<RunStatus, "info" | "success" | "error" | "default"> = {
  running: "info",
  success: "success",
  failed: "error",
  stopped: "default",
}

const statusLabelMap: Record<RunStatus, string> = {
  running: "Running",
  success: "Exit 0",
  failed: "Failed",
  stopped: "Stopped",
}

export function PtyDrawer({
  open,
  onToggleOpen,
  runs,
  activeRunId,
  onSelectRun,
  onStopRun,
  onClearRun,
  onCloseRun,
  activeContext,
  onRunAdHoc,
}: PtyDrawerProps) {
  const [tall, setTall] = useState(false)
  const [adHocInput, setAdHocInput] = useState("")

  const activeRun = runs.find((run) => run.id === activeRunId) ?? runs[0] ?? null
  const runningCount = runs.filter((run) => run.status === "running").length

  const submitAdHoc = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = adHocInput.trim()
    if (!trimmed) return
    onRunAdHoc(trimmed)
    setAdHocInput("")
  }

  return (
    <Paper
      square
      variant="outlined"
      sx={{
        flexShrink: 0,
        borderLeft: 0,
        borderRight: 0,
        borderBottom: 0,
        bgcolor: "background.paper",
      }}
    >
      {/* Collapsed / Header bar */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 36,
          px: 1,
          gap: 1,
          borderBottom: open ? 1 : 0,
          borderColor: "divider",
          cursor: open ? "default" : "pointer",
        }}
        onClick={!open ? onToggleOpen : undefined}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
          <IconButton
            size="small"
            aria-label={open ? "Collapse PTY terminal" : "Expand PTY terminal"}
            aria-expanded={open}
            aria-controls="pty-terminal-panel"
            onClick={(event) => {
              event.stopPropagation()
              onToggleOpen()
            }}
          >
            {open ? <ExpandMoreIcon fontSize="small" /> : <ExpandLessIcon fontSize="small" />}
          </IconButton>
          <TerminalOutlinedIcon fontSize="small" sx={{ color: "info.main" }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            PTY Output
          </Typography>
          {runningCount > 0 && (
            <Chip
              label={`${runningCount} active`}
              color="info"
              variant="outlined"
              sx={{ fontWeight: 500 }}
            />
          )}
          {!open && activeRun && (
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{ fontFamily: "monospace", ml: 0.5 }}
            >
              [{activeRun.contextLabel}:{activeRun.branch}] {activeRun.title} —{" "}
              {statusLabelMap[activeRun.status]}
            </Typography>
          )}
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          {open && activeRun && (
            <>
              {activeRun.status === "running" && (
                <Tooltip title="Stop active process">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label="Stop active process"
                    onClick={() => onStopRun(activeRun.id)}
                  >
                    <StopIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              <Tooltip title="Clear output">
                <IconButton
                  size="small"
                  aria-label="Clear terminal output"
                  onClick={() => onClearRun(activeRun.id)}
                >
                  <DeleteSweepOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title={tall ? "Restore height" : "Maximize terminal"}>
                <IconButton
                  size="small"
                  aria-label={tall ? "Restore terminal height" : "Maximize terminal"}
                  onClick={() => setTall((prev) => !prev)}
                >
                  {tall ? (
                    <CloseFullscreenIcon fontSize="small" />
                  ) : (
                    <OpenInFullIcon fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      </Box>

      {open && (
        <Box
          id="pty-terminal-panel"
          sx={{
            display: "flex",
            flexDirection: "column",
            height: tall ? 380 : 230,
            transition: "height 150ms ease",
          }}
        >
          {/* Run Tabs + Ad Hoc command input */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: 1,
              borderColor: "divider",
              px: 1,
              gap: 1,
              bgcolor: "background.default",
            }}
          >
            <Tabs
              value={activeRun?.id ?? false}
              onChange={(_, value: string) => onSelectRun(value)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{ minHeight: 34, flex: 1 }}
            >
              {runs.map((run) => (
                <Tab
                  key={run.id}
                  value={run.id}
                  sx={{ minHeight: 34, py: 0.25, px: 1 }}
                  label={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                      <Box
                        sx={{
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          bgcolor:
                            run.status === "running"
                              ? "info.main"
                              : run.status === "success"
                                ? "success.main"
                                : run.status === "failed"
                                  ? "error.main"
                                  : "text.disabled",
                        }}
                      />
                      <Typography variant="caption" sx={{ fontWeight: 500 }}>
                        {run.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        ({run.contextLabel})
                      </Typography>
                      <Box
                        component="span"
                        role="button"
                        aria-label={`Close ${run.title}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          onCloseRun(run.id)
                        }}
                        sx={{
                          display: "inline-flex",
                          alignItems: "center",
                          ml: 0.25,
                          p: 0.2,
                          borderRadius: 0.5,
                          color: "text.secondary",
                          "&:hover": { color: "text.primary", bgcolor: "action.hover" },
                        }}
                      >
                        <CloseIcon sx={{ fontSize: 13 }} />
                      </Box>
                    </Box>
                  }
                />
              ))}
            </Tabs>

            <Box
              component="form"
              onSubmit={submitAdHoc}
              sx={{ width: 280, flexShrink: 0, py: 0.4 }}
            >
              <TextField
                fullWidth
                size="small"
                placeholder={`Ad hoc in ${activeContext.label}...`}
                value={adHocInput}
                onChange={(event) => setAdHocInput(event.target.value)}
                slotProps={{
                  htmlInput: {
                    "aria-label": "Run ad hoc command",
                    style: { fontFamily: "monospace", fontSize: 12, padding: "4px 6px" },
                  },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontFamily: "monospace" }}
                        >
                          $
                        </Typography>
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          type="submit"
                          size="small"
                          disabled={!adHocInput.trim()}
                          aria-label="Execute ad hoc command"
                          sx={{ p: 0.25 }}
                        >
                          <PlayArrowIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>
          </Box>

          {/* Terminal surface (xterm.js placeholder) */}
          {activeRun ? (
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                bgcolor: "#090c10",
                px: 1.5,
                py: 1,
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  pb: 0.75,
                  mb: 0.75,
                  borderBottom: 1,
                  borderColor: "divider",
                }}
              >
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ fontFamily: "monospace" }}
                >
                  cwd: {activeRun.workingDir} ({activeRun.branch})
                </Typography>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <Chip
                    label={statusLabelMap[activeRun.status]}
                    color={statusColorMap[activeRun.status]}
                    variant="outlined"
                  />
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontFamily: "monospace" }}
                  >
                    {activeRun.duration}
                  </Typography>
                </Box>
              </Box>
              <Box
                sx={{
                  flex: 1,
                  minHeight: 0,
                  overflow: "auto",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                  fontSize: "0.78rem",
                  lineHeight: 1.55,
                  color: "#cbd5e1",
                  whiteSpace: "pre-wrap",
                }}
              >
                {activeRun.lines.length > 0 ? (
                  activeRun.lines.map((line, index) => (
                    <Box
                      key={`${activeRun.id}-${index}`}
                      sx={{
                        color: line.startsWith("$")
                          ? "info.light"
                          : line.startsWith("✓") || line.startsWith("Done")
                            ? "success.light"
                            : line.startsWith("!") || line.toLowerCase().includes("error")
                              ? "error.light"
                              : "#cbd5e1",
                      }}
                    >
                      {line}
                    </Box>
                  ))
                ) : (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontFamily: "monospace" }}
                  >
                    Output cleared.
                  </Typography>
                )}
              </Box>
            </Box>
          ) : (
            <Box
              sx={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                bgcolor: "#090c10",
                color: "text.secondary",
              }}
            >
              <Typography variant="caption">
                Run an operation or enter an ad hoc command above to inspect PTY output.
              </Typography>
            </Box>
          )}
        </Box>
      )}
    </Paper>
  )
}
