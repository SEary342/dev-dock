import { Box, Button, Chip, Divider, Typography } from "@mui/material"
import { type DockerView } from "./types"

const viewTabs: { value: Exclude<DockerView, "logs">; label: string }[] = [
  { value: "containers", label: "Containers" },
  { value: "compose", label: "Compose" },
  { value: "images", label: "Images" },
]

type DockerWorkspaceNavigationProps = {
  view: DockerView
  runningCount: number
  stoppedCount: number
  imageCount: number
  onViewChange: (view: Exclude<DockerView, "logs">) => void
}

export function DockerWorkspaceNavigation({
  view,
  runningCount,
  stoppedCount,
  imageCount,
  onViewChange,
}: DockerWorkspaceNavigationProps) {
  if (view === "logs") return null

  return (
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
        <Chip size="small" label={`${runningCount} running`} color="success" variant="outlined" />
        <Chip size="small" label={`${stoppedCount} stopped`} variant="outlined" />
        <Divider orientation="vertical" flexItem sx={{ mx: 0.75 }} />
        <Typography variant="caption" color="text.secondary">
          Images
        </Typography>
        <Chip size="small" label={imageCount} variant="outlined" />
      </Box>
      <Box sx={{ flex: 1 }} />
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.25, alignSelf: "stretch" }}>
        {viewTabs.map((tab) => (
          <Button
            key={tab.value}
            size="small"
            color={view === tab.value ? "primary" : "inherit"}
            onClick={() => onViewChange(tab.value)}
            sx={{
              px: 1.25,
              borderRadius: 0,
              borderBottom: 2,
              borderColor: view === tab.value ? "primary.main" : "transparent",
            }}
          >
            {tab.label}
          </Button>
        ))}
      </Box>
    </Box>
  )
}
