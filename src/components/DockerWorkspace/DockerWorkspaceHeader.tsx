import { Box, Button, Chip, CircularProgress, IconButton, Typography } from "@mui/material"
import ArrowBackIcon from "@mui/icons-material/ArrowBack"
import DownloadIcon from "@mui/icons-material/Download"
import RefreshIcon from "@mui/icons-material/Refresh"
import ViewInArIcon from "@mui/icons-material/ViewInAr"
import { dockerDaemon } from "./dockerMockData"
import { type DockerContainer, type DockerView } from "./types"

type DockerWorkspaceHeaderProps = {
  view: DockerView
  container?: DockerContainer
  daemonAvailable: boolean
  refreshing: boolean
  onBack: () => void
  onPullImage: () => void
  onRefresh: () => void
}

export function DockerWorkspaceHeader({
  view,
  container,
  daemonAvailable,
  refreshing,
  onBack,
  onPullImage,
  onRefresh,
}: DockerWorkspaceHeaderProps) {
  const isLogsView = view === "logs"

  return (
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
        {isLogsView ? (
          <IconButton size="small" aria-label="Back to Docker view" onClick={onBack}>
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        ) : (
          <ViewInArIcon color="primary" fontSize="small" />
        )}
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" noWrap>
            {isLogsView ? `${container?.name ?? "Container"} logs` : "Docker"}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            {isLogsView
              ? `${container?.image ?? ""} · ${container?.id.slice(0, 12) ?? ""}`
              : `${dockerDaemon.context} · ${dockerDaemon.socket}`}
          </Typography>
        </Box>
        {!isLogsView && (
          <Chip
            size="small"
            color={daemonAvailable ? "success" : "error"}
            variant="outlined"
            label={daemonAvailable ? `Connected · Engine ${dockerDaemon.version}` : "Unavailable"}
          />
        )}
      </Box>
      {!isLogsView && (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
          {view === "images" && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<DownloadIcon fontSize="small" />}
              onClick={onPullImage}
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
            onClick={onRefresh}
          >
            {refreshing ? "Refreshing…" : "Refresh"}
          </Button>
        </Box>
      )}
    </Box>
  )
}
