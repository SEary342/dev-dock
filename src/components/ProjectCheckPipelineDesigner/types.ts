import type { Operation, WorkingContext } from "../../types"

type CheckPipelineJob = {
  id: string
  operationId: string
}

export type CheckPipelineStage = {
  id: string
  name: string
  jobs: CheckPipelineJob[]
}

export type JobStatus = "ready" | "queued" | "running" | "passed"

export type PipelineRun = {
  status: "running" | "passed"
  activeStageIndex: number
  startedAt: string
  jobs: Record<string, JobStatus>
}

export type ProjectCheckPipelineDesignerProps = {
  context: WorkingContext
  operations: Operation[]
  stages: CheckPipelineStage[]
  onChangeStages: (stages: CheckPipelineStage[]) => void
}

export type StageCardProps = {
  stage: CheckPipelineStage
  index: number
  operations: Operation[]
  isRunning: boolean
  pipelineRun: PipelineRun | null
  onRename: (name: string) => void
  onRemove: () => void
  onAddJob: () => void
  onUpdateJob: (jobId: string, operationId: string) => void
  onRemoveJob: (jobId: string) => void
}
