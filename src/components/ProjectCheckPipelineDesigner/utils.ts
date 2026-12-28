import type { PipelineRun, PipelineStageRun } from "../../types"

export function createId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

export function getStageRun(
  stageId: string,
  pipelineRun: PipelineRun | null,
): PipelineStageRun | undefined {
  return pipelineRun?.stages.find((stage) => stage.stageId === stageId)
}
