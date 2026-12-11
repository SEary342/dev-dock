import { useState } from "react"
import { Alert, Box } from "@mui/material"
import { ComposeView } from "./ComposeView"
import { ContainerLogsView } from "./ContainerLogsView"
import { ContainersView } from "./ContainersView"
import { DockerDialogs } from "./DockerDialogs"
import { DockerUnavailable } from "./DockerUnavailable"
import { DockerWorkspaceHeader } from "./DockerWorkspaceHeader"
import { DockerWorkspaceNavigation } from "./DockerWorkspaceNavigation"
import { ImagesView } from "./ImagesView"
import {
  dockerDaemon,
  initialDockerContainers,
  initialDockerImages,
  initialDockerLogs,
} from "./dockerMockData"
import {
  type DockerContainer,
  type DockerContainerStatus,
  type DockerImage,
  type DockerView,
  type Notice,
} from "./types"
import { getStatusLabel, getUpdatedStatusText, isRunningStatus } from "./utils"

export default function DockerWorkspace() {
  const [containers, setContainers] = useState(initialDockerContainers)
  const [images, setImages] = useState(initialDockerImages)
  const [view, setView] = useState<DockerView>("containers")
  const [returnView, setReturnView] = useState<Exclude<DockerView, "logs">>("containers")
  const [selectedContainerId, setSelectedContainerId] = useState(
    initialDockerContainers[0]?.id ?? "",
  )
  const [logsContainerId, setLogsContainerId] = useState("")
  const [logOutput, setLogOutput] = useState(initialDockerLogs)
  const [daemonAvailable, setDaemonAvailable] = useState(dockerDaemon.available)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [removeContainer, setRemoveContainer] = useState<DockerContainer | null>(null)
  const [removeImage, setRemoveImage] = useState<DockerImage | null>(null)
  const [pullDialogOpen, setPullDialogOpen] = useState(false)
  const [pullImageName, setPullImageName] = useState("")
  const [pulling, setPulling] = useState(false)

  const logsContainer = containers.find((container) => container.id === logsContainerId)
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

  const copyLogs = async (logs: string[]) => {
    try {
      await navigator.clipboard.writeText(logs.join("\n"))
      showNotice("Displayed logs copied to clipboard.", "success")
    } catch {
      showNotice("Unable to copy logs. Check clipboard permissions.", "error")
    }
  }

  return (
    <Box
      sx={{ display: "flex", flex: 1, minHeight: 0, flexDirection: "column", overflow: "hidden" }}
    >
      <DockerWorkspaceHeader
        view={view}
        container={logsContainer}
        daemonAvailable={daemonAvailable}
        refreshing={refreshing}
        onBack={() => setView(returnView)}
        onPullImage={() => setPullDialogOpen(true)}
        onRefresh={refreshDocker}
      />
      <DockerWorkspaceNavigation
        view={view}
        runningCount={runningCount}
        stoppedCount={stoppedCount}
        imageCount={images.length}
        onViewChange={setView}
      />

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
          <DockerUnavailable refreshing={refreshing} onRetry={refreshDocker} />
        ) : view === "logs" ? (
          <ContainerLogsView
            key={logsContainerId}
            container={logsContainer}
            logOutput={logOutput}
            onClear={(containerId) =>
              setLogOutput((previous) => ({ ...previous, [containerId]: [] }))
            }
            onCopy={copyLogs}
          />
        ) : view === "containers" ? (
          <ContainersView
            containers={containers}
            selectedContainerId={selectedContainerId}
            onSelectContainer={setSelectedContainerId}
            onOpenLogs={openLogs}
            onStatusChange={updateContainerStatus}
            onRemoveContainer={setRemoveContainer}
          />
        ) : view === "compose" ? (
          <ComposeView
            containers={containers}
            onOpenLogs={openLogs}
            onProjectStatusChange={updateProjectStatus}
          />
        ) : (
          <ImagesView containers={containers} images={images} onRemoveImage={setRemoveImage} />
        )}
      </Box>

      <DockerDialogs
        removeContainer={removeContainer}
        removeImage={removeImage}
        pullDialogOpen={pullDialogOpen}
        pullImageName={pullImageName}
        pulling={pulling}
        onCloseRemoveContainer={() => setRemoveContainer(null)}
        onCloseRemoveImage={() => setRemoveImage(null)}
        onClosePullDialog={() => setPullDialogOpen(false)}
        onConfirmRemoveContainer={removeSelectedContainer}
        onConfirmRemoveImage={removeSelectedImage}
        onPullImageNameChange={setPullImageName}
        onPullImage={pullImage}
      />
    </Box>
  )
}
