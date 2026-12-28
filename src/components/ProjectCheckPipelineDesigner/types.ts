import type {
  Operation,
  PipelineJobStatus,
  PipelineRun,
  PipelineStage,
  PipelineStageRun,
  PipelineStageStatus,
  WorkingContext,
} from "../../types"

export type JobStatus = "ready" | PipelineJobStatus
export type StageStatus = "ready" | PipelineStageStatus
export type PipelineStatusBadge = JobStatus | StageStatus | PipelineRun["status"]

export type ProjectCheckPipelineDesignerProps = {
  context: WorkingContext
  operations: Operation[]
  stages: PipelineStage[]
  pipelineRun: PipelineRun | null
  confirmModifyingOps: boolean
  errorMessage?: string | null
  onClearError?: () => void
  onRequestTrust: (contextId: string) => void
  onChangeStages: (stages: PipelineStage[]) => void
  onStartPipeline: () => Promise<void> | void
  onRetryStage: (stageId: string) => Promise<void> | void
  onRetryJob: (stageId: string, jobId: string) => Promise<void> | void
  onCancelPipeline: (runId: string) => void
  onInspectJobOutput: (processRunId: string) => void
}

export type StageCardProps = {
  stage: PipelineStage
  index: number
  operations: Operation[]
  isRunning: boolean
  stageRun?: PipelineStageRun
  onRename: (name: string) => void
  onRemove: () => void
  onAddJob: () => void
  onUpdateJob: (jobId: string, operationId: string) => void
  onRemoveJob: (jobId: string) => void
  onRetryStage: () => void
  onRetryJob: (jobId: string) => void
  onInspectJobOutput: (processRunId: string) => void
}
