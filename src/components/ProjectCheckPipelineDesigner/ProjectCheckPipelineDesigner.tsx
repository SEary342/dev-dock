import { useMemo, useState } from "react"
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from "@mui/material"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import StopIcon from "@mui/icons-material/Stop"
import PipelineStageList from "./PipelineStageList"
import StatusChip from "./StatusChip"
import type { ProjectCheckPipelineDesignerProps } from "./types"
import { createId } from "./utils"
import type { Operation, PipelineStage } from "../../types"

export function ProjectCheckPipelineDesigner({
  context,
  operations,
  stages,
  pipelineRun,
  confirmModifyingOps,
  errorMessage,
  onClearError,
  onRequestTrust,
  onChangeStages,
  onStartPipeline,
  onRetryStage,
  onRetryJob,
  onCancelPipeline,
  onInspectJobOutput,
}: ProjectCheckPipelineDesignerProps) {
  const [confirmation, setConfirmation] = useState<{
    operations: Operation[]
    action: () => void
    label: string
  } | null>(null)

  const projectOperations = useMemo(
    () =>
      operations.filter(
        (operation) =>
          !operation.hidden && (!operation.ownerRepo || operation.ownerRepo === context.repoName),
      ),
    [context.repoName, operations],
  )

  const isRunning = pipelineRun?.status === "running"
  const hasJobs = stages.some((stage) => stage.jobs.length > 0)

  const destructiveOps = useMemo(() => {
    const byId = new Map(projectOperations.map((op) => [op.id, op]))
    const seen = new Set<string>()
    const found: Operation[] = []
    for (const stage of stages) {
      for (const job of stage.jobs) {
        const op = byId.get(job.operationId)
        if (op?.destructive && !seen.has(op.id)) {
          seen.add(op.id)
          found.push(op)
        }
      }
    }
    return found
  }, [projectOperations, stages])

  const updateStages = (nextStages: PipelineStage[]) => {
    onChangeStages(nextStages)
  }

  const updateStage = (stageId: string, update: (stage: PipelineStage) => PipelineStage) => {
    updateStages(stages.map((stage) => (stage.id === stageId ? update(stage) : stage)))
  }

  const addStage = () => {
    updateStages([
      ...stages,
      {
        id: createId("stage"),
        name: `Stage ${stages.length + 1}`,
        jobs: [],
      },
    ])
  }

  const addJob = (stageId: string) => {
    const operationId = projectOperations[0]?.id
    if (!operationId) return

    updateStage(stageId, (stage) => ({
      ...stage,
      jobs: [...stage.jobs, { id: createId("job"), operationId }],
    }))
  }

  const handleRunClick = () => {
    if (isRunning || !hasJobs) return
    if (!context.trusted) {
      onRequestTrust(context.id)
      return
    }
    if (confirmModifyingOps && destructiveOps.length > 0) {
      setConfirmation({
        operations: destructiveOps,
        action: () => void onStartPipeline(),
        label: "Run pipeline",
      })
      return
    }
    void onStartPipeline()
  }

  const requestRetry = (action: () => void, label: string, targetOperations: Operation[]) => {
    if (isRunning) return
    if (!context.trusted) {
      onRequestTrust(context.id)
      return
    }
    if (confirmModifyingOps && targetOperations.some((operation) => operation.destructive)) {
      setConfirmation({
        operations: targetOperations.filter((operation) => operation.destructive),
        action,
        label,
      })
      return
    }
    action()
  }

  const retryStage = (stageId: string) => {
    const byId = new Map(projectOperations.map((operation) => [operation.id, operation]))
    const stage = stages.find((item) => item.id === stageId)
    if (!stage) return
    const targetOperations = stage.jobs
      .map((job) => byId.get(job.operationId))
      .filter((operation): operation is Operation => Boolean(operation))
    requestRetry(() => void onRetryStage(stageId), "Retry stage", targetOperations)
  }

  const retryJob = (stageId: string, jobId: string) => {
    const stage = stages.find((item) => item.id === stageId)
    const job = stage?.jobs.find((item) => item.id === jobId)
    const operation = projectOperations.find((item) => item.id === job?.operationId)
    if (!operation) return
    requestRetry(() => void onRetryJob(stageId, jobId), "Retry job", [operation])
  }

  return (
    <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
      <Stack spacing={2}>
        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1.5}
          sx={{
            alignItems: { xs: "stretch", sm: "center" },
            justifyContent: "space-between",
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Dev Pipeline
          </Typography>

          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: "center", justifyContent: "flex-end", flexShrink: 0 }}
          >
            {pipelineRun && (
              <Stack
                direction="row"
                spacing={0.75}
                sx={{ alignItems: "baseline", mr: 1, minWidth: 0 }}
              >
                <Typography variant="caption" color="text.secondary" noWrap>
                  Last run ({pipelineRun.contextLabel}
                  {pipelineRun.branch ? ` · ${pipelineRun.branch}` : ""})
                </Typography>
                <Typography variant="body2" noWrap sx={{ flexShrink: 0 }}>
                  {new Date(pipelineRun.startedAt).toLocaleTimeString()}
                </Typography>
              </Stack>
            )}

            {pipelineRun && <StatusChip status={pipelineRun.status} />}

            {isRunning && pipelineRun ? (
              <Button
                variant="outlined"
                color="error"
                size="medium"
                startIcon={<StopIcon />}
                onClick={() => onCancelPipeline(pipelineRun.runId)}
              >
                Cancel
              </Button>
            ) : (
              <Button
                variant="contained"
                size="medium"
                startIcon={<PlayArrowIcon />}
                onClick={handleRunClick}
                disabled={!hasJobs || !context.id}
              >
                Run pipeline
              </Button>
            )}
          </Stack>
        </Stack>

        {errorMessage && (
          <Alert severity="error" onClose={onClearError}>
            {errorMessage}
          </Alert>
        )}

        <Divider />

        <PipelineStageList
          stages={stages}
          operations={projectOperations}
          isRunning={Boolean(isRunning)}
          pipelineRun={pipelineRun}
          onAddStage={addStage}
          onRenameStage={(stageId, name) => updateStage(stageId, (stage) => ({ ...stage, name }))}
          onRemoveStage={(stageId) => updateStages(stages.filter((stage) => stage.id !== stageId))}
          onAddJob={addJob}
          onUpdateJob={(stageId, jobId, operationId) =>
            updateStage(stageId, (stage) => ({
              ...stage,
              jobs: stage.jobs.map((job) => (job.id === jobId ? { ...job, operationId } : job)),
            }))
          }
          onRemoveJob={(stageId, jobId) =>
            updateStage(stageId, (stage) => ({
              ...stage,
              jobs: stage.jobs.filter((job) => job.id !== jobId),
            }))
          }
          onRetryStage={retryStage}
          onRetryJob={retryJob}
          onInspectJobOutput={onInspectJobOutput}
        />
      </Stack>

      <Dialog
        open={Boolean(confirmation)}
        onClose={() => setConfirmation(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Confirm modifying pipeline</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This pipeline includes modifying operations:{" "}
            {confirmation?.operations.map((op) => op.name).join(", ")}. Run against{" "}
            <strong>{context.label}</strong> ({context.path})?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmation(null)}>Cancel</Button>
          <Button
            color="warning"
            variant="contained"
            onClick={() => {
              const action = confirmation?.action
              setConfirmation(null)
              action?.()
            }}
          >
            {confirmation?.label}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
