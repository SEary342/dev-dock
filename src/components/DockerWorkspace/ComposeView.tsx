import { useMemo } from "react"
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material"
import Inventory2Icon from "@mui/icons-material/Inventory2"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import StopIcon from "@mui/icons-material/Stop"
import TerminalIcon from "@mui/icons-material/Terminal"
import { DockerStatusChip } from "./DockerStatusChip"
import { type DockerContainer } from "./types"
import { isRunningStatus } from "./utils"

type ComposeViewProps = {
  containers: DockerContainer[]
  onOpenLogs: (container: DockerContainer) => void
  onProjectStatusChange: (projectName: string, status: "running" | "stopped") => void
}

export function ComposeView({ containers, onOpenLogs, onProjectStatusChange }: ComposeViewProps) {
  const composeProjects = useMemo(() => {
    const projects = new Map<string, DockerContainer[]>()
    for (const container of containers) {
      if (!container.composeProject) continue
      const projectContainers = projects.get(container.composeProject) ?? []
      projectContainers.push(container)
      projects.set(container.composeProject, projectContainers)
    }
    return [...projects.entries()].map(([name, projectContainers]) => ({
      name,
      containers: projectContainers,
      runningCount: projectContainers.filter((container) => isRunningStatus(container.status))
        .length,
      stoppedCount: projectContainers.filter((container) => container.status === "stopped").length,
    }))
  }, [containers])

  const standaloneContainers = containers.filter((container) => !container.composeProject)

  return (
    <Stack spacing={1.5} sx={{ maxWidth: 1120 }}>
      <Typography variant="body2" color="text.secondary">
        Containers grouped by Compose project. Containers without a project label are listed
        separately below.
      </Typography>
      {composeProjects.map((project) => (
        <Paper key={project.name} variant="outlined" sx={{ p: 1.5 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              mb: 1,
              flexWrap: "wrap",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Inventory2Icon fontSize="small" color="action" />
              <Typography variant="subtitle2">{project.name}</Typography>
              <Chip
                size="small"
                label={`${project.runningCount} running`}
                color="success"
                variant="outlined"
              />
              <Chip size="small" label={`${project.stoppedCount} stopped`} variant="outlined" />
            </Box>
            <Box sx={{ display: "flex", gap: 0.5 }}>
              <Tooltip title="Start project">
                <IconButton
                  size="small"
                  aria-label={`Start ${project.name} project`}
                  onClick={() => onProjectStatusChange(project.name, "running")}
                >
                  <PlayArrowIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Stop project">
                <IconButton
                  size="small"
                  aria-label={`Stop ${project.name} project`}
                  onClick={() => onProjectStatusChange(project.name, "stopped")}
                >
                  <StopIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Restart project">
                <IconButton
                  size="small"
                  aria-label={`Restart ${project.name} project`}
                  onClick={() => onProjectStatusChange(project.name, "running")}
                >
                  <RestartAltIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Button
                size="small"
                startIcon={<TerminalIcon fontSize="small" />}
                disabled={project.containers.length === 0}
                onClick={() => onOpenLogs(project.containers[0])}
              >
                Project logs
              </Button>
            </Box>
          </Box>
          <Divider sx={{ mb: 0.5 }} />
          {project.containers.map((container) => (
            <Box
              key={container.id}
              sx={{
                display: "grid",
                gridTemplateColumns: "minmax(170px, 1fr) minmax(180px, 1.5fr) auto auto",
                alignItems: "center",
                gap: 1,
                py: 0.75,
                borderBottom: 1,
                borderColor: "divider",
                "&:last-child": { borderBottom: 0 },
              }}
            >
              <Typography variant="body2">{container.name}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
                {container.image}
              </Typography>
              <DockerStatusChip status={container.status} />
              <Tooltip title={`View logs for ${container.name}`}>
                <IconButton size="small" onClick={() => onOpenLogs(container)}>
                  <TerminalIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          ))}
        </Paper>
      ))}
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          Standalone containers
        </Typography>
        {standaloneContainers.length > 0 ? (
          standaloneContainers.map((container) => (
            <Box key={container.id} sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.5 }}>
              <Typography variant="body2" sx={{ flex: 1 }}>
                {container.name}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {container.image}
              </Typography>
              <DockerStatusChip status={container.status} />
              <IconButton
                size="small"
                aria-label={`View logs for ${container.name}`}
                onClick={() => onOpenLogs(container)}
              >
                <TerminalIcon fontSize="small" />
              </IconButton>
            </Box>
          ))
        ) : (
          <Typography variant="body2" color="text.secondary">
            No standalone containers.
          </Typography>
        )}
      </Paper>
    </Stack>
  )
}
