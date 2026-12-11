import { useEffect, useMemo, useRef, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import ArrowBackIcon from "@mui/icons-material/ArrowBack"
import ContentCopyIcon from "@mui/icons-material/ContentCopy"
import DeleteIcon from "@mui/icons-material/Delete"
import DownloadIcon from "@mui/icons-material/Download"
import Inventory2Icon from "@mui/icons-material/Inventory2"
import PauseIcon from "@mui/icons-material/Pause"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import RefreshIcon from "@mui/icons-material/Refresh"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import SearchIcon from "@mui/icons-material/Search"
import StopIcon from "@mui/icons-material/Stop"
import TerminalIcon from "@mui/icons-material/Terminal"
import ViewInArIcon from "@mui/icons-material/ViewInAr"
import WarningAmberIcon from "@mui/icons-material/WarningAmber"
import {
  dockerDaemon,
  initialDockerContainers,
  initialDockerImages,
  initialDockerLogs,
  type DockerContainer,
  type DockerContainerStatus,
  type DockerImage,
} from "../dockerMockData"

type DockerView = "containers" | "compose" | "images" | "logs"
type Notice = { severity: "success" | "info" | "warning" | "error"; message: string }

const viewTabs: { value: Exclude<DockerView, "logs">; label: string }[] = [
  { value: "containers", label: "Containers" },
  { value: "compose", label: "Compose" },
  { value: "images", label: "Images" },
]

function getStatusColor(
  status: DockerContainerStatus,
): "success" | "warning" | "error" | "info" | "default" {
  switch (status) {
    case "running":
      return "success"
    case "stopped":
      return "default"
    case "restarting":
      return "warning"
    case "unhealthy":
      return "error"
    case "paused":
      return "info"
  }
}

function getStatusLabel(status: DockerContainerStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

function isRunningStatus(status: DockerContainerStatus): boolean {
  return status === "running" || status === "unhealthy"
}

function getUpdatedStatusText(status: DockerContainerStatus): string {
  switch (status) {
    case "running":
      return "Up just now"
    case "stopped":
      return "Exited (0) just now"
    case "restarting":
      return "Restarting (1) just now"
    case "unhealthy":
      return "Up (unhealthy)"
    case "paused":
      return "Up (paused)"
  }
}

function formatDate(timestamp: string | undefined): string {
  if (!timestamp) return "—"
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? timestamp : date.toLocaleString()
}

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

function StatusChip({ status }: { status: DockerContainerStatus }) {
  return (
    <Chip
      size="small"
      label={getStatusLabel(status)}
      color={getStatusColor(status)}
      variant={status === "stopped" ? "outlined" : "filled"}
    />
  )
}

export function DockerWorkspace() {
  const [containers, setContainers] = useState(initialDockerContainers)
  const [images, setImages] = useState(initialDockerImages)
  const [view, setView] = useState<DockerView>("containers")
  const [returnView, setReturnView] = useState<Exclude<DockerView, "logs">>("containers")
  const [selectedContainerId, setSelectedContainerId] = useState(
    initialDockerContainers[0]?.id ?? "",
  )
  const [containerQuery, setContainerQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [logsContainerId, setLogsContainerId] = useState("")
  const [logQuery, setLogQuery] = useState("")
  const [logLineCount, setLogLineCount] = useState(50)
  const [followLogs, setFollowLogs] = useState(true)
  const [pauseScrolling, setPauseScrolling] = useState(false)
  const [logOutput, setLogOutput] = useState(initialDockerLogs)
  const [daemonAvailable, setDaemonAvailable] = useState(dockerDaemon.available)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [removeContainer, setRemoveContainer] = useState<DockerContainer | null>(null)
  const [removeImage, setRemoveImage] = useState<DockerImage | null>(null)
  const [pullDialogOpen, setPullDialogOpen] = useState(false)
  const [pullImageName, setPullImageName] = useState("")
  const [pulling, setPulling] = useState(false)
  const logEndRef = useRef<HTMLDivElement | null>(null)

  const selectedContainer = containers.find((container) => container.id === selectedContainerId)
  const logsContainer = containers.find((container) => container.id === logsContainerId)

  const filteredContainers = useMemo(() => {
    const query = containerQuery.trim().toLowerCase()
    return containers.filter((container) => {
      const matchesStatus = statusFilter === "all" || container.status === statusFilter
      const matchesQuery =
        !query ||
        container.name.toLowerCase().includes(query) ||
        container.image.toLowerCase().includes(query)
      return matchesStatus && matchesQuery
    })
  }, [containerQuery, containers, statusFilter])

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

  const visibleLogs = useMemo(() => {
    if (!logsContainer) return []
    const query = logQuery.trim().toLowerCase()
    return (logOutput[logsContainer.id] ?? [])
      .slice(-logLineCount)
      .filter((line) => !query || line.toLowerCase().includes(query))
  }, [logLineCount, logOutput, logQuery, logsContainer])

  useEffect(() => {
    if (followLogs && !pauseScrolling) {
      logEndRef.current?.scrollIntoView({ block: "end" })
    }
  }, [followLogs, pauseScrolling, visibleLogs])

  const runningCount = containers.filter((container) => isRunningStatus(container.status)).length
  const stoppedCount = containers.filter((container) => container.status === "stopped").length

  const showNotice = (message: string, severity: Notice["severity"] = "info") => {
    setNotice({ message, severity })
  }

  const updateContainerStatus = (containerId: string, status: DockerContainerStatus) => {
    setContainers((previous) =>
      previous.map((container) =>
        container.id === containerId
          ? {
              ...container,
              status,
              statusText: getUpdatedStatusText(status),
              startedAt: status === "running" ? new Date().toISOString() : container.startedAt,
              cpu: status === "running" ? "0.4%" : "—",
              memory: status === "running" ? "128 MiB / 2 GiB" : "—",
            }
          : container,
      ),
    )
    showNotice(
      `${containers.find((container) => container.id === containerId)?.name ?? "Container"}: ${getStatusLabel(status).toLowerCase()}.`,
    )
  }

  const updateProjectStatus = (projectName: string, status: "running" | "stopped") => {
    const projectContainers = containers.filter(
      (container) => container.composeProject === projectName,
    )
    setContainers((previous) =>
      previous.map((container) =>
        container.composeProject === projectName
          ? {
              ...container,
              status,
              statusText: getUpdatedStatusText(status),
              startedAt: status === "running" ? new Date().toISOString() : container.startedAt,
              cpu: status === "running" ? "0.4%" : "—",
              memory: status === "running" ? "128 MiB / 2 GiB" : "—",
            }
          : container,
      ),
    )
    showNotice(
      `${projectName}: ${status === "running" ? "started" : "stopped"} ${projectContainers.length} containers.`,
    )
  }

  const openLogs = (container: DockerContainer) => {
    setLogsContainerId(container.id)
    setLogQuery("")
    setReturnView(view === "logs" ? returnView : view)
    setView("logs")
  }

  const refreshDocker = () => {
    setRefreshing(true)
    window.setTimeout(() => {
      setRefreshing(false)
      setDaemonAvailable(true)
      showNotice("Mock Docker data refreshed.")
    }, 650)
  }

  const removeSelectedContainer = () => {
    if (!removeContainer) return
    const removedId = removeContainer.id
    setContainers((previous) => previous.filter((container) => container.id !== removedId))
    if (selectedContainerId === removedId) setSelectedContainerId("")
    if (logsContainerId === removedId) setView(returnView)
    setRemoveContainer(null)
    showNotice(`${removeContainer.name} removed from the mock environment.`)
  }

  const removeSelectedImage = () => {
    if (!removeImage) return
    setImages((previous) => previous.filter((image) => image.id !== removeImage.id))
    setRemoveImage(null)
    showNotice(`${removeImage.repository}:${removeImage.tag} removed from the mock image list.`)
  }

  const pullImage = () => {
    const imageName = pullImageName.trim()
    if (!imageName) return
    const tagSeparator = imageName.lastIndexOf(":")
    const hasTag = tagSeparator > imageName.lastIndexOf("/")
    const repository = hasTag ? imageName.slice(0, tagSeparator) : imageName
    const tag = hasTag ? imageName.slice(tagSeparator + 1) || "latest" : "latest"
    setPulling(true)
    window.setTimeout(() => {
      const image: DockerImage = {
        id: `img-${Date.now()}`,
        repository,
        tag,
        imageId: "sha256:pending-mock-pull",
        size: "Pull complete",
        createdAt: new Date().toISOString().slice(0, 10),
        containers: 0,
      }
      setImages((previous) => [
        image,
        ...previous.filter(
          (existing) => `${existing.repository}:${existing.tag}` !== `${repository}:${tag}`,
        ),
      ])
      setPulling(false)
      setPullDialogOpen(false)
      setPullImageName("")
      showNotice(`${repository}:${tag} added to the mock image list.`, "success")
    }, 900)
  }

  const copyLogs = async () => {
    try {
      await navigator.clipboard.writeText(visibleLogs.join("\n"))
      showNotice("Displayed logs copied to clipboard.", "success")
    } catch {
      showNotice("Unable to copy logs. Check clipboard permissions.", "error")
    }
  }

  const currentTab: Exclude<DockerView, "logs"> = view === "logs" ? returnView : view

  return (
    <Box
      sx={{ display: "flex", flex: 1, minHeight: 0, flexDirection: "column", overflow: "hidden" }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.25,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          borderBottom: 1,
          borderColor: "divider",
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
          {view === "logs" ? (
            <IconButton
              size="small"
              aria-label="Back to Docker view"
              onClick={() => setView(returnView)}
            >
              <ArrowBackIcon fontSize="small" />
            </IconButton>
          ) : (
            <ViewInArIcon color="primary" fontSize="small" />
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" noWrap>
              {view === "logs" ? `${logsContainer?.name ?? "Container"} logs` : "Docker"}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {view === "logs"
                ? `${logsContainer?.image ?? ""} · ${logsContainer?.id.slice(0, 12) ?? ""}`
                : `${dockerDaemon.context} · ${dockerDaemon.socket}`}
            </Typography>
          </Box>
          {view !== "logs" && (
            <Chip
              size="small"
              color={daemonAvailable ? "success" : "error"}
              variant="outlined"
              label={daemonAvailable ? `Connected · Engine ${dockerDaemon.version}` : "Unavailable"}
            />
          )}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
          {view !== "logs" && (
            <>
              {view === "images" && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<DownloadIcon fontSize="small" />}
                  onClick={() => setPullDialogOpen(true)}
                >
                  Pull image
                </Button>
              )}
              <Button
                size="small"
                variant="outlined"
                startIcon={
                  refreshing ? (
                    <CircularProgress size={14} color="inherit" />
                  ) : (
                    <RefreshIcon fontSize="small" />
                  )
                }
                disabled={refreshing}
                onClick={refreshDocker}
              >
                {refreshing ? "Refreshing…" : "Refresh"}
              </Button>
            </>
          )}
        </Box>
      </Box>

      {view !== "logs" && (
        <Box
          sx={{
            px: 2,
            display: "flex",
            alignItems: "center",
            gap: 2,
            borderBottom: 1,
            borderColor: "divider",
            flexShrink: 0,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, py: 1 }}>
            <Typography variant="caption" color="text.secondary">
              Containers
            </Typography>
            <Chip
              size="small"
              label={`${runningCount} running`}
              color="success"
              variant="outlined"
            />
            <Chip size="small" label={`${stoppedCount} stopped`} variant="outlined" />
            <Divider orientation="vertical" flexItem sx={{ mx: 0.75 }} />
            <Typography variant="caption" color="text.secondary">
              Images
            </Typography>
            <Chip size="small" label={images.length} variant="outlined" />
          </Box>
          <Box sx={{ flex: 1 }} />
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.25, alignSelf: "stretch" }}>
            {viewTabs.map((tab) => (
              <Button
                key={tab.value}
                size="small"
                color={currentTab === tab.value ? "primary" : "inherit"}
                onClick={() => setView(tab.value)}
                sx={{
                  px: 1.25,
                  borderRadius: 0,
                  borderBottom: 2,
                  borderColor: currentTab === tab.value ? "primary.main" : "transparent",
                }}
              >
                {tab.label}
              </Button>
            ))}
          </Box>
        </Box>
      )}

      {notice && (
        <Alert
          severity={notice.severity}
          onClose={() => setNotice(null)}
          sx={{ mx: 2, mt: 1, py: 0 }}
        >
          {notice.message}
        </Alert>
      )}

      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
        {!daemonAvailable ? (
          <Paper variant="outlined" sx={{ maxWidth: 720, mx: "auto", mt: 4, p: 3 }}>
            <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
              <WarningAmberIcon color="error" />
              <Typography variant="h6">Docker daemon unavailable</Typography>
              <Typography variant="body2" color="text.secondary">
                DevDock cannot reach the configured Docker context. Check that Docker is running,
                then reconnect to refresh containers and images.
              </Typography>
              <Button variant="contained" onClick={refreshDocker} disabled={refreshing}>
                {refreshing ? "Reconnecting…" : "Retry connection"}
              </Button>
            </Stack>
          </Paper>
        ) : view === "logs" ? (
          <Stack spacing={1.25} sx={{ height: "100%", minHeight: 300 }}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                flexWrap: "wrap",
                flexShrink: 0,
              }}
            >
              <TextField
                size="small"
                placeholder="Search logs..."
                value={logQuery}
                onChange={(event) => setLogQuery(event.target.value)}
                sx={{ width: { xs: "100%", sm: 260 } }}
                slotProps={{
                  htmlInput: { "aria-label": "Search container logs" },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <TextField
                select
                size="small"
                label="Recent lines"
                value={logLineCount}
                onChange={(event) => setLogLineCount(Number(event.target.value))}
                sx={{ width: 140 }}
              >
                {[25, 50, 100].map((count) => (
                  <MenuItem key={count} value={count}>
                    {count} lines
                  </MenuItem>
                ))}
              </TextField>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={followLogs}
                    onChange={(event) => setFollowLogs(event.target.checked)}
                  />
                }
                label={<Typography variant="caption">Follow</Typography>}
              />
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={pauseScrolling}
                    onChange={(event) => setPauseScrolling(event.target.checked)}
                  />
                }
                label={<Typography variant="caption">Pause scrolling</Typography>}
              />
              <Box sx={{ flex: 1 }} />
              <Tooltip title="Copy displayed logs">
                <IconButton size="small" aria-label="Copy displayed logs" onClick={copyLogs}>
                  <ContentCopyIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Button
                size="small"
                onClick={() =>
                  logsContainer &&
                  setLogOutput((previous) => ({ ...previous, [logsContainer.id]: [] }))
                }
              >
                Clear output
              </Button>
            </Box>
            <Paper
              variant="outlined"
              sx={{
                flex: 1,
                minHeight: 0,
                overflow: "auto",
                p: 1.5,
                bgcolor: "#090c10",
                color: "#cbd5e1",
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
                fontSize: "0.78rem",
              }}
            >
              {visibleLogs.length > 0 ? (
                <Box
                  component="pre"
                  sx={{ m: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                  {visibleLogs.map((line, index) => (
                    <Box
                      key={`${index}-${line}`}
                      component="span"
                      sx={{
                        display: "block",
                        color: line.includes(" ERROR ")
                          ? "#fca5a5"
                          : line.includes(" WARN ")
                            ? "#fcd34d"
                            : "inherit",
                      }}
                    >
                      {line}
                    </Box>
                  ))}
                  <Box component="span" ref={logEndRef} sx={{ display: "block" }} />
                </Box>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  {logQuery ? "No log lines match this search." : "No output to display."}
                </Typography>
              )}
            </Paper>
            <Typography variant="caption" color="text.secondary">
              Showing {visibleLogs.length} lines · Mock log stream
            </Typography>
          </Stack>
        ) : view === "containers" ? (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: selectedContainer
                ? { xs: "minmax(0, 1fr)", xl: "minmax(0, 1fr) 340px" }
                : "minmax(0, 1fr)",
              gap: 1.5,
              alignItems: "start",
            }}
          >
            <Stack spacing={1}>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <TextField
                  size="small"
                  placeholder="Search name or image..."
                  value={containerQuery}
                  onChange={(event) => setContainerQuery(event.target.value)}
                  sx={{ minWidth: 220, flex: 1 }}
                  slotProps={{
                    htmlInput: { "aria-label": "Search containers by name or image" },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <TextField
                  select
                  size="small"
                  label="Status"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  sx={{ width: 160 }}
                >
                  <MenuItem value="all">All statuses</MenuItem>
                  {(["running", "stopped", "restarting", "unhealthy", "paused"] as const).map(
                    (status) => (
                      <MenuItem key={status} value={status}>
                        {getStatusLabel(status)}
                      </MenuItem>
                    ),
                  )}
                </TextField>
              </Box>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" aria-label="Docker containers">
                  <TableHead>
                    <TableRow>
                      <TableCell>Name</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Image</TableCell>
                      <TableCell>Ports</TableCell>
                      <TableCell>Compose project</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredContainers.map((container) => (
                      <TableRow
                        key={container.id}
                        hover
                        selected={selectedContainerId === container.id}
                        onClick={() => setSelectedContainerId(container.id)}
                        sx={{ cursor: "pointer" }}
                      >
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {container.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {container.statusText}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <StatusChip status={container.status} />
                        </TableCell>
                        <TableCell>
                          <Typography
                            variant="caption"
                            sx={{ fontFamily: "monospace", whiteSpace: "nowrap" }}
                          >
                            {container.image}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography
                            variant="caption"
                            sx={{ fontFamily: "monospace", whiteSpace: "nowrap" }}
                          >
                            {container.ports.join(", ") || "—"}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {container.composeProject ? (
                            <Chip
                              size="small"
                              label={container.composeProject}
                              variant="outlined"
                            />
                          ) : (
                            <Typography variant="caption" color="text.secondary">
                              Standalone
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="View logs">
                            <IconButton
                              size="small"
                              aria-label={`View logs for ${container.name}`}
                              onClick={(event) => {
                                event.stopPropagation()
                                setSelectedContainerId(container.id)
                                openLogs(container)
                              }}
                            >
                              <TerminalIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    ))}
                    {filteredContainers.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                            {containers.length === 0
                              ? "No containers found in this Docker context."
                              : "No containers match the current search and status filter."}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Stack>
            {selectedContainer && (
              <ContainerDetails
                container={selectedContainer}
                onLogs={() => openLogs(selectedContainer)}
                onStatusChange={(status) => updateContainerStatus(selectedContainer.id, status)}
                onRemove={() => setRemoveContainer(selectedContainer)}
              />
            )}
          </Box>
        ) : view === "compose" ? (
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
                    <Chip
                      size="small"
                      label={`${project.stoppedCount} stopped`}
                      variant="outlined"
                    />
                  </Box>
                  <Box sx={{ display: "flex", gap: 0.5 }}>
                    <Tooltip title="Start project">
                      <IconButton
                        size="small"
                        aria-label={`Start ${project.name} project`}
                        onClick={() => updateProjectStatus(project.name, "running")}
                      >
                        <PlayArrowIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Stop project">
                      <IconButton
                        size="small"
                        aria-label={`Stop ${project.name} project`}
                        onClick={() => updateProjectStatus(project.name, "stopped")}
                      >
                        <StopIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Restart project">
                      <IconButton
                        size="small"
                        aria-label={`Restart ${project.name} project`}
                        onClick={() => updateProjectStatus(project.name, "running")}
                      >
                        <RestartAltIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Button
                      size="small"
                      startIcon={<TerminalIcon fontSize="small" />}
                      disabled={project.containers.length === 0}
                      onClick={() => openLogs(project.containers[0])}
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
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ fontFamily: "monospace" }}
                    >
                      {container.image}
                    </Typography>
                    <StatusChip status={container.status} />
                    <Tooltip title={`View logs for ${container.name}`}>
                      <IconButton size="small" onClick={() => openLogs(container)}>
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
              {containers.filter((container) => !container.composeProject).length > 0 ? (
                containers
                  .filter((container) => !container.composeProject)
                  .map((container) => (
                    <Box
                      key={container.id}
                      sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.5 }}
                    >
                      <Typography variant="body2" sx={{ flex: 1 }}>
                        {container.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {container.image}
                      </Typography>
                      <StatusChip status={container.status} />
                      <IconButton
                        size="small"
                        aria-label={`View logs for ${container.name}`}
                        onClick={() => openLogs(container)}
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
        ) : (
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label="Docker images">
              <TableHead>
                <TableRow>
                  <TableCell>Repository:tag</TableCell>
                  <TableCell>Image ID</TableCell>
                  <TableCell>Size</TableCell>
                  <TableCell>Created</TableCell>
                  <TableCell>Containers</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {images.map((image) => {
                  const containerCount = containers.filter(
                    (container) => container.image === `${image.repository}:${image.tag}`,
                  ).length
                  return (
                    <TableRow key={image.id} hover>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                          {image.repository}:{image.tag}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ fontFamily: "monospace" }}
                        >
                          {image.imageId}
                        </Typography>
                      </TableCell>
                      <TableCell>{image.size}</TableCell>
                      <TableCell>{image.createdAt}</TableCell>
                      <TableCell>{containerCount}</TableCell>
                      <TableCell align="right">
                        <Tooltip title="Remove image">
                          <span>
                            <IconButton
                              size="small"
                              aria-label={`Remove ${image.repository}:${image.tag}`}
                              disabled={containerCount > 0}
                              onClick={() => setRemoveImage(image)}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {images.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                        No images are available in this Docker context.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Box>

      <Dialog open={Boolean(removeContainer)} onClose={() => setRemoveContainer(null)}>
        <DialogTitle>Remove container?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Remove <strong>{removeContainer?.name}</strong> from the mock Docker environment? This
            action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveContainer(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={removeSelectedContainer}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(removeImage)}
        onClose={() => setRemoveImage(null)}
        aria-labelledby="remove-image-title"
      >
        <DialogTitle id="remove-image-title">Remove image?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Remove{" "}
            <strong>
              {removeImage?.repository}:{removeImage?.tag}
            </strong>{" "}
            from the mock image list?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveImage(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={removeSelectedImage}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={pullDialogOpen}
        onClose={() => !pulling && setPullDialogOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Pull image</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 1.5 }}>
            Add an image to the local mock list. Pull progress will be connected to Docker Engine
            later.
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Image"
            placeholder="nginx:1.27-alpine"
            value={pullImageName}
            onChange={(event) => setPullImageName(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && !pulling && pullImage()}
            disabled={pulling}
          />
          {pulling && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1.5 }}>
              <CircularProgress size={16} />
              <Typography variant="caption" color="text.secondary">
                Simulating image pull…
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPullDialogOpen(false)} disabled={pulling}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={pullImage}
            disabled={!pullImageName.trim() || pulling}
          >
            Pull
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

function ContainerDetails({
  container,
  onLogs,
  onStatusChange,
  onRemove,
}: {
  container: DockerContainer
  onLogs: () => void
  onStatusChange: (status: DockerContainerStatus) => void
  onRemove: () => void
}) {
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
          <StatusChip status={container.status} />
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
