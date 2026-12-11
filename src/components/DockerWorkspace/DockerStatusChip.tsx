import { Chip } from "@mui/material"
import { type DockerContainerStatus } from "./types"
import { getStatusColor, getStatusLabel } from "./utils"

export function DockerStatusChip({ status }: { status: DockerContainerStatus }) {
  return (
    <Chip
      size="small"
      label={getStatusLabel(status)}
      color={getStatusColor(status)}
      variant={status === "stopped" ? "outlined" : "filled"}
    />
  )
}
