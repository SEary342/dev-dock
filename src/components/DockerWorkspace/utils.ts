import type { DockerContainerStatus } from "./types"

export function getStatusColor(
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

export function getStatusLabel(status: DockerContainerStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

export function isRunningStatus(status: DockerContainerStatus): boolean {
  return status === "running" || status === "unhealthy"
}

export function getUpdatedStatusText(status: DockerContainerStatus): string {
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

export function formatDate(timestamp: string | undefined): string {
  if (!timestamp) return "—"
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? timestamp : date.toLocaleString()
}
