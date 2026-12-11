import { useMemo, useState } from "react"
import {
  Box,
  Chip,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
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
import SearchIcon from "@mui/icons-material/Search"
import TerminalIcon from "@mui/icons-material/Terminal"
import { ContainerDetails } from "./ContainerDetails"
import { DockerStatusChip } from "./DockerStatusChip"
import { type DockerContainer, type DockerContainerStatus } from "./types"
import { getStatusLabel } from "./utils"

type ContainersViewProps = {
  containers: DockerContainer[]
  selectedContainerId: string
  onSelectContainer: (containerId: string) => void
  onOpenLogs: (container: DockerContainer) => void
  onStatusChange: (containerId: string, status: DockerContainerStatus) => void
  onRemoveContainer: (container: DockerContainer) => void
}

export function ContainersView({
  containers,
  selectedContainerId,
  onSelectContainer,
  onOpenLogs,
  onStatusChange,
  onRemoveContainer,
}: ContainersViewProps) {
  const [containerQuery, setContainerQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")

  const selectedContainer = containers.find((container) => container.id === selectedContainerId)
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

  return (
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
                  onClick={() => onSelectContainer(container.id)}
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
                    <DockerStatusChip status={container.status} />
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
                      <Chip size="small" label={container.composeProject} variant="outlined" />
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
                          onSelectContainer(container.id)
                          onOpenLogs(container)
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
          onLogs={() => onOpenLogs(selectedContainer)}
          onStatusChange={(status) => onStatusChange(selectedContainer.id, status)}
          onRemove={() => onRemoveContainer(selectedContainer)}
        />
      )}
    </Box>
  )
}
