import type { PipelineRun, PipelineStageRun } from "../../types"
import { JobStatus, StageStatus } from "./types"
import ReplayIcon from "@mui/icons-material/Replay"
import PlayIcon from "@mui/icons-material/PlayArrow"

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

export function getStageRun(
  stageId: string,
  pipelineRun: PipelineRun | null,
): PipelineStageRun | undefined {
  return pipelineRun?.stages.find((stage) => stage.stageId === stageId)
}

export function getRunAction(status: JobStatus | StageStatus, size = 18) {
  if (status === "ready") {
    return {
      label: "Run",
      icon: <PlayIcon sx={{ fontSize: size }} />,
    }
  }

  return {
    label: "Retry",
    icon: <ReplayIcon sx={{ fontSize: size }} />,
  }
}
