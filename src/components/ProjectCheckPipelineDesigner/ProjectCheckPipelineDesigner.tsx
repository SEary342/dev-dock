import { useState } from "react"
import { Box, Button, Divider, Stack, Typography } from "@mui/material"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import PipelineStageList from "./PipelineStageList"
import StatusChip from "./StatusChip"
import type { CheckPipelineStage, PipelineRun, ProjectCheckPipelineDesignerProps } from "./types"
import { createId } from "./utils"

export function ProjectCheckPipelineDesigner({
  context,
  operations,
  stages,
  onChangeStages,
}: ProjectCheckPipelineDesignerProps) {
  const projectOperations = operations.filter(
    (operation) => !operation.ownerRepo || operation.ownerRepo === context.repoName,
  )
  const [pipelineRun, setPipelineRun] = useState<PipelineRun | null>(null)

  const isRunning = pipelineRun?.status === "running"
  const hasJobs = stages.some((stage) => stage.jobs.length > 0)

  const updateStages = (nextStages: CheckPipelineStage[]) => {
    onChangeStages(nextStages)
    setPipelineRun(null)
  }

  const updateStage = (
    stageId: string,
    update: (stage: CheckPipelineStage) => CheckPipelineStage,
  ) => {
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

  const runPipeline = async () => {
    if (isRunning || !hasJobs) return

    const jobs = Object.fromEntries(
      stages.flatMap((stage) => stage.jobs.map((job) => [job.id, "queued" as const])),
    )

    setPipelineRun({
      status: "running",
      activeStageIndex: 0,
      startedAt: new Date().toISOString(),
      jobs,
    })

    for (const [stageIndex, stage] of stages.entries()) {
      setPipelineRun((previous) =>
        previous
          ? {
              ...previous,
              activeStageIndex: stageIndex,
              jobs: {
                ...previous.jobs,
                ...Object.fromEntries(stage.jobs.map((job) => [job.id, "running" as const])),
              },
            }
          : previous,
      )

      await Promise.all(
        stage.jobs.map(() => new Promise<void>((resolve) => window.setTimeout(resolve, 650))),
      )

      setPipelineRun((previous) =>
        previous
          ? {
              ...previous,
              jobs: {
                ...previous.jobs,
                ...Object.fromEntries(stage.jobs.map((job) => [job.id, "passed" as const])),
              },
            }
          : previous,
      )
    }

    setPipelineRun((previous) => (previous ? { ...previous, status: "passed" } : previous))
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
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              Check pipeline
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {context.repoName} · {context.branch}
              {" · "}Stages run in order, operations run in parallel
            </Typography>
          </Box>

          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: "center", justifyContent: "flex-end" }}
          >
            {pipelineRun && (
              <Stack spacing={0} sx={{ mr: 1 }}>
                <Typography variant="caption" color="text.secondary">
                  Last run
                </Typography>
                <Typography variant="body2">
                  {new Date(pipelineRun.startedAt).toLocaleTimeString()}
                </Typography>
              </Stack>
            )}

            {pipelineRun && (
              <StatusChip status={pipelineRun.status === "passed" ? "passed" : "running"} />
            )}

            <Button
              variant="contained"
              size="medium"
              startIcon={<PlayArrowIcon />}
              onClick={() => void runPipeline()}
              disabled={!hasJobs || isRunning}
            >
              {isRunning ? "Running…" : "Run pipeline"}
            </Button>
          </Stack>
        </Stack>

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
        />
      </Stack>
    </Box>
  )
}
