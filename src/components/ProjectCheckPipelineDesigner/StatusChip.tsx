import { Chip } from "@mui/material"
import type { PipelineStatusBadge } from "./types"

const statusConfig: Record<
  PipelineStatusBadge,
  {
    label: string
    color: "default" | "info" | "success" | "error" | "warning"
    outlined?: boolean
  }
> = {
  ready: { label: "Ready", color: "default", outlined: true },
  queued: { label: "Queued", color: "default", outlined: true },
  running: { label: "Running", color: "info" },
  passed: { label: "Passed", color: "success" },
  failed: { label: "Failed", color: "error" },
  cancelled: { label: "Cancelled", color: "warning" },
  skipped: { label: "Skipped", color: "default", outlined: true },
}

export default function StatusChip({ status }: { status: PipelineStatusBadge }) {
  const config = statusConfig[status]

  return (
    <Chip
      size="small"
      label={config.label}
      color={config.color}
      variant={config.outlined ? "outlined" : "filled"}
      sx={{ height: 22, fontSize: "0.7rem" }}
    />
  )
}
