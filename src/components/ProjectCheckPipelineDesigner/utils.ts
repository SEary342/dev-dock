import type { CheckPipelineStage, JobStatus, PipelineRun } from "./types"

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

export function getStageStatus(stageIndex: number, pipelineRun: PipelineRun | null): JobStatus {
  if (!pipelineRun) return "ready"
  if (pipelineRun.status === "passed" || stageIndex < pipelineRun.activeStageIndex) {
    return "passed"
  }
  return stageIndex === pipelineRun.activeStageIndex ? "running" : "queued"
}
