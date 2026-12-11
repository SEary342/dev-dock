import { Box, Button, Divider, IconButton, Paper, Stack, Tooltip, Typography } from "@mui/material"
import DeleteIcon from "@mui/icons-material/Delete"
import PauseIcon from "@mui/icons-material/Pause"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import StopIcon from "@mui/icons-material/Stop"
import TerminalIcon from "@mui/icons-material/Terminal"
import { DockerStatusChip } from "./DockerStatusChip"
import { type DockerContainer, type DockerContainerStatus } from "./types"
import { formatDate, isRunningStatus } from "./utils"

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" noWrap sx={{ fontFamily: "monospace" }}>
        {value}
      </Typography>
    </Box>
  )
}

type ContainerDetailsProps = {
  container: DockerContainer
  onLogs: () => void
  onStatusChange: (status: DockerContainerStatus) => void
  onRemove: () => void
}

export function ContainerDetails({
  container,
  onLogs,
  onStatusChange,
  onRemove,
}: ContainerDetailsProps) {
  const isRunning = isRunningStatus(container.status)
  const isPaused = container.status === "paused"

  return (
    <Paper variant="outlined" sx={{ p: 1.5, position: "sticky", top: 0 }}>
      <Stack spacing={1.5}>
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 1,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" noWrap>
              {container.name}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
              {container.id}
            </Typography>
          </Box>
          <DockerStatusChip status={container.status} />
        </Box>

        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
          {container.status === "stopped" ? (
            <Button
              size="small"
              variant="contained"
              startIcon={<PlayArrowIcon fontSize="small" />}
              onClick={() => onStatusChange("running")}
            >
              Start
            </Button>
          ) : (
            <Button
              size="small"
              variant="outlined"
              startIcon={<StopIcon fontSize="small" />}
              onClick={() => onStatusChange("stopped")}
            >
              Stop
            </Button>
          )}
          <Tooltip title="Restart container">
            <IconButton
              size="small"
              aria-label={`Restart ${container.name}`}
              onClick={() => onStatusChange("running")}
            >
              <RestartAltIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {isPaused ? (
            <Tooltip title="Unpause container">
              <IconButton
                size="small"
                aria-label={`Unpause ${container.name}`}
                onClick={() => onStatusChange("running")}
              >
                <PlayArrowIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          ) : (
            <Tooltip title="Pause container">
              <IconButton
                size="small"
                aria-label={`Pause ${container.name}`}
                disabled={!isRunning}
                onClick={() => onStatusChange("paused")}
              >
                <PauseIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Remove container">
            <IconButton
              size="small"
              aria-label={`Remove ${container.name}`}
              color="error"
              onClick={onRemove}
            >
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button size="small" startIcon={<TerminalIcon fontSize="small" />} onClick={onLogs}>
            Logs
          </Button>
        </Box>

        <Divider />
        <Typography variant="overline" color="text.secondary">
          Configuration
        </Typography>
        <Stack spacing={1}>
          <Metric label="Image" value={container.image} />
          <Metric label="Command" value={container.command} />
          <Metric label="Ports" value={container.ports.join(", ") || "None published"} />
          <Metric label="Compose project" value={container.composeProject ?? "Standalone"} />
          <Metric label="Created" value={formatDate(container.createdAt)} />
          <Metric label="Started" value={formatDate(container.startedAt)} />
        </Stack>

        <Divider />
        <Typography variant="overline" color="text.secondary">
          Resource usage
        </Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1 }}>
          <Metric label="CPU" value={container.cpu} />
          <Metric label="Memory" value={container.memory} />
          <Metric label="Network I/O" value={container.networkIo} />
          <Metric label="Block I/O" value={container.blockIo} />
        </Box>
      </Stack>
    </Paper>
  )
}
