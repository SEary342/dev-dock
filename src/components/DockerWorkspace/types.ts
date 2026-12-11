export type DockerContainerStatus = "running" | "stopped" | "restarting" | "unhealthy" | "paused"

export type DockerContainer = {
  id: string
  name: string
  image: string
  status: DockerContainerStatus
  statusText: string
  ports: string[]
  composeProject?: string
  createdAt: string
  startedAt?: string
  command: string
  cpu: string
  memory: string
  networkIo: string
  blockIo: string
}

export type DockerImage = {
  id: string
  repository: string
  tag: string
  imageId: string
  size: string
  createdAt: string
  containers: number
}

export type DockerView = "containers" | "compose" | "images" | "logs"
export type Notice = { severity: "success" | "info" | "warning" | "error"; message: string }
