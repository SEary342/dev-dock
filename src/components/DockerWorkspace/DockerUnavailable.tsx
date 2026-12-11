import { Button, Paper, Stack, Typography } from "@mui/material"
import WarningAmberIcon from "@mui/icons-material/WarningAmber"

type DockerUnavailableProps = {
  refreshing: boolean
  onRetry: () => void
}

export function DockerUnavailable({ refreshing, onRetry }: DockerUnavailableProps) {
  return (
    <Paper variant="outlined" sx={{ maxWidth: 720, mx: "auto", mt: 4, p: 3 }}>
      <Stack spacing={1.5} sx={{ alignItems: "flex-start" }}>
        <WarningAmberIcon color="error" />
        <Typography variant="h6">Docker daemon unavailable</Typography>
        <Typography variant="body2" color="text.secondary">
          DevDock cannot reach the configured Docker context. Check that Docker is running, then
          reconnect to refresh containers and images.
        </Typography>
        <Button variant="contained" onClick={onRetry} disabled={refreshing}>
          {refreshing ? "Reconnecting…" : "Retry connection"}
        </Button>
      </Stack>
    </Paper>
  )
}
