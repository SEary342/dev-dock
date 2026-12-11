import { Chip } from "@mui/material"
import type { JobStatus } from "./types"

const statusConfig: Record<JobStatus, { label: string; color: "default" | "info" | "success" }> = {
  ready: { label: "Ready", color: "default" },
  queued: { label: "Queued", color: "default" },
  running: { label: "Running", color: "info" },
  passed: { label: "Passed", color: "success" },
}

export default function StatusChip({ status }: { status: JobStatus }) {
  const config = statusConfig[status]

  return (
    <Chip
      size="small"
      label={config.label}
      color={config.color}
      variant={status === "ready" || status === "queued" ? "outlined" : "filled"}
      sx={{ height: 22, fontSize: "0.7rem" }}
    />
  )
}
