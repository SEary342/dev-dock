
import { useState } from "react"
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import type { Operation, WorkingContext } from "../workbenchData"

type CheckPipelineJob = {
  id: string
  operationId: string
}

export type CheckPipelineStage = {
  id: string
  name: string
  jobs: CheckPipelineJob[]
}

type JobStatus = "ready" | "queued" | "running" | "passed"

type PipelineRun = {
  status: "running" | "passed"
  activeStageIndex: number
  startedAt: string
  jobs: Record<string, JobStatus>
}

export const initialDevDockCheckPipeline: CheckPipelineStage[] = [
  {
    id: "stage-fast-checks",
    name: "Fast checks",
    jobs: [
      { id: "job-build", operationId: "op-discovered-pkg-build" },
      { id: "job-rust-check", operationId: "op-devdock-cargo-check" },
    ],
  },
  {
    id: "stage-tests",
    name: "Tests",
    jobs: [{ id: "job-test-suite", operationId: "op-devdock-npm-test" }],
  },
]

type ProjectCheckPipelineDesignerProps = {
  context: WorkingContext
  operations: Operation[]
  stages: CheckPipelineStage[]
  onChangeStages: (stages: CheckPipelineStage[]) => void
}

const createId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`

const statusConfig: Record<
  JobStatus,
  { label: string; color: "default" | "info" | "success" }
> = {
  ready: { label: "Ready", color: "default" },
  queued: { label: "Queued", color: "default" },
  running: { label: "Running", color: "info" },
  passed: { label: "Passed", color: "success" },
}

function StatusChip({ status }: { status: JobStatus }) {
  const config = statusConfig[status]

  return (
    <Chip
      size="small"
      label={config.label}
      color={config.color}
      variant={
        status === "ready" || status === "queued" ? "outlined" : "filled"
      }
      sx={{ height: 22, fontSize: "0.7rem" }}
    />
  )
}

type StageCardProps = {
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

function StageCard({
  stage,
  index,
  operations,
  isRunning,
  pipelineRun,
  onRename,
  onRemove,
  onAddJob,
  onUpdateJob,
  onRemoveJob,
}: StageCardProps) {
  const [isEditing, setIsEditing] = useState(false)
  const stageStatus: JobStatus = !pipelineRun
    ? "ready"
    : pipelineRun.status === "passed" ||
        index < pipelineRun.activeStageIndex
      ? "passed"
      : index === pipelineRun.activeStageIndex
        ? "running"
        : "queued"

  return (
    <Paper
      variant="outlined"
      sx={{
        width: { xs: "100%", md: 320 },
        flexShrink: 0,
        overflow: "hidden",
        borderColor:
          stageStatus === "running" ? "primary.main" : "divider",
        transition: "border-color 150ms ease",
      }}
    >
      <Box sx={{ px: 1.5, py: 1.25 }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: "center" }}
        >
          <Box
            sx={{
              width: 28,
              height: 28,
              flexShrink: 0,
              borderRadius: 1,
              display: "grid",
              placeItems: "center",
              bgcolor: "action.selected",
              color: "text.secondary",
              fontSize: "0.8rem",
              fontWeight: 700,
            }}
          >
            {index + 1}
          </Box>

          {isEditing ? (
            <TextField
              variant="standard"
              size="small"
              fullWidth
              value={stage.name}
              disabled={!isEditing || isRunning}
              onChange={(event) => onRename(event.target.value)}
              slotProps={{
                htmlInput: {
                  "aria-label": `Stage ${index + 1} name`,
                  sx: { fontWeight: 600 },
                },
              }}
            />
          ) : (
            <Typography variant="subtitle2" noWrap sx={{ flex: 1, minWidth: 0 }}>
              {stage.name}
            </Typography>
          )}

          <StatusChip status={stageStatus} />

          <Button
            size="small"
            disabled={isRunning}
            startIcon={isEditing ? undefined : <EditOutlinedIcon fontSize="small" />}
            onClick={() => setIsEditing((editing) => !editing)}
          >
            {isEditing ? "Done" : "Edit"}
          </Button>

          {isEditing && (
            <Tooltip title="Remove stage">
              <span>
                <IconButton
                  size="small"
                  disabled={isRunning}
                  onClick={onRemove}
                  aria-label={`Remove ${stage.name}`}
                >
                  <DeleteOutlinedIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          )}
        </Stack>
      </Box>

      {stageStatus === "running" && (
        <LinearProgress sx={{ height: 2 }} />
      )}

      <Divider />

      <Stack spacing={0} sx={{ p: 1 }}>
        {stage.jobs.length === 0 ? (
          <Box
            sx={{
              py: 3,
              px: 1,
              textAlign: "center",
              border: "1px dashed",
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            <Typography variant="body2" color="text.secondary">
              No operations added
            </Typography>
            <Typography variant="caption" color="text.disabled">
              {isEditing ? "Add an operation to this stage" : "Edit this stage to add an operation"}
            </Typography>
          </Box>
        ) : (
          stage.jobs.map((job, jobIndex) => {
            const jobStatus = pipelineRun?.jobs[job.id] ?? "ready"

            return (
              <Box key={job.id}>
                {jobIndex > 0 && <Divider sx={{ my: 0.75 }} />}

                <Stack
                  direction="row"
                  spacing={0.75}
                  sx={{ alignItems: "center", minWidth: 0 }}
                >
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      flexShrink: 0,
                      bgcolor:
                        jobStatus === "passed"
                          ? "success.main"
                          : jobStatus === "running"
                            ? "info.main"
                            : "action.disabled",
                    }}
                  />

                  <TextField
                    select
                    variant="standard"
                    size="small"
                    fullWidth
                    value={job.operationId}
                    disabled={!isEditing || isRunning}
                    onChange={(event) =>
                      onUpdateJob(job.id, event.target.value)
                    }
                    slotProps={{
                      htmlInput: { "aria-label": "Check operation" },
                    }}
                    sx={{
                      minWidth: 0,
                      "& .MuiInputBase-root": { fontSize: "0.85rem" },
                    }}
                  >
                    {operations.map((operation) => (
                      <MenuItem key={operation.id} value={operation.id}>
                        {operation.name}
                      </MenuItem>
                    ))}
                  </TextField>

                  <StatusChip status={jobStatus} />

                  {isEditing && (
                    <Tooltip title="Remove operation">
                      <span>
                        <IconButton
                          size="small"
                          disabled={isRunning}
                          onClick={() => onRemoveJob(job.id)}
                          aria-label="Remove operation"
                        >
                          <DeleteOutlinedIcon sx={{ fontSize: 17 }} />
                        </IconButton>
                      </span>
                    </Tooltip>
                  )}
                </Stack>
              </Box>
            )
          })
        )}
      </Stack>

      {isEditing && (
        <>
          <Divider />
          <Box sx={{ p: 1 }}>
            <Button
              size="small"
              fullWidth
              variant="text"
              startIcon={<AddIcon />}
              disabled={!operations.length || isRunning}
              onClick={onAddJob}
              sx={{ justifyContent: "flex-start" }}
            >
              Add operation
            </Button>
          </Box>
        </>
      )}
    </Paper>
  )
}

export function ProjectCheckPipelineDesigner({
  context,
  operations,
  stages,
  onChangeStages,
}: ProjectCheckPipelineDesignerProps) {
  const projectOperations = operations.filter(
    (operation) =>
      !operation.ownerRepo || operation.ownerRepo === context.repoName,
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
    updateStages(
      stages.map((stage) =>
        stage.id === stageId ? update(stage) : stage,
      ),
    )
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
      stages.flatMap((stage) =>
        stage.jobs.map((job) => [job.id, "queued" as const]),
      ),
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
                ...Object.fromEntries(
                  stage.jobs.map((job) => [job.id, "running" as const]),
                ),
              },
            }
          : previous,
      )

      await Promise.all(
        stage.jobs.map(
          () =>
            new Promise<void>((resolve) =>
              window.setTimeout(resolve, 650),
            ),
        ),
      )

      setPipelineRun((previous) =>
        previous
          ? {
              ...previous,
              jobs: {
                ...previous.jobs,
                ...Object.fromEntries(
                  stage.jobs.map((job) => [job.id, "passed" as const]),
                ),
              },
            }
          : previous,
      )
    }

    setPipelineRun((previous) =>
      previous ? { ...previous, status: "passed" } : previous,
    )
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
              <StatusChip
                status={
                  pipelineRun.status === "passed" ? "passed" : "running"
                }
              />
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

        {stages.length === 0 ? (
          <Box
            sx={{
              py: 6,
              px: 2,
              textAlign: "center",
              border: "1px dashed",
              borderColor: "divider",
              borderRadius: 2,
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              No pipeline stages
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mb: 2 }}
            >
              Add a stage to start building your check pipeline.
            </Typography>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={addStage}
            >
              Add first stage
            </Button>
          </Box>
        ) : (
          <Box sx={{ overflowX: "hidden", pb: 1 }}>
            <Stack
              direction={{ xs: "column", md: "row" }}
              sx={{
                alignItems: "flex-start",
                flexWrap: { xs: "nowrap", md: "wrap" },
                minWidth: 0,
                columnGap: 1.5,
                rowGap: 1.5,
              }}
            >
              {stages.map((stage, index) => (
                <Stack
                  key={stage.id}
                  direction={{ xs: "column", md: "row" }}
                  spacing={1.5}
                  sx={{
                    alignItems: { xs: "center", md: "flex-start" },
                    width: { xs: "100%", md: "auto" },
                    flexShrink: 0,
                  }}
                >
                  <StageCard
                    stage={stage}
                    index={index}
                    operations={projectOperations}
                    isRunning={Boolean(isRunning)}
                    pipelineRun={pipelineRun}
                    onRename={(name) =>
                      updateStage(stage.id, (current) => ({
                        ...current,
                        name,
                      }))
                    }
                    onRemove={() =>
                      updateStages(
                        stages.filter((item) => item.id !== stage.id),
                      )
                    }
                    onAddJob={() => addJob(stage.id)}
                    onUpdateJob={(jobId, operationId) =>
                      updateStage(stage.id, (current) => ({
                        ...current,
                        jobs: current.jobs.map((job) =>
                          job.id === jobId ? { ...job, operationId } : job,
                        ),
                      }))
                    }
                    onRemoveJob={(jobId) =>
                      updateStage(stage.id, (current) => ({
                        ...current,
                        jobs: current.jobs.filter((job) => job.id !== jobId),
                      }))
                    }
                  />

                  {index < stages.length - 1 && (
                    <Typography
                      color="text.disabled"
                      aria-hidden="true"
                      sx={{
                        alignSelf: "center",
                        transform: {
                          xs: "rotate(90deg)",
                          md: "none",
                        },
                      }}
                    >
                      →
                    </Typography>
                  )}
                </Stack>
              ))}

              <Stack
                direction={{ xs: "column", md: "row" }}
                spacing={1.5}
                sx={{
                  alignItems: "center",
                  width: { xs: "100%", md: "auto" },
                  flexShrink: 0,
                }}
              >
                <Typography
                  color="text.disabled"
                  aria-hidden="true"
                  sx={{
                    transform: {
                      xs: "rotate(90deg)",
                      md: "none",
                    },
                  }}
                >
                  →
                </Typography>
                <Paper
                  variant="outlined"
                  sx={{
                    width: { xs: "100%", md: 180 },
                    minHeight: 100,
                    flexShrink: 0,
                    borderStyle: "dashed",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  <Button
                    color="inherit"
                    startIcon={<AddIcon />}
                    disabled={isRunning}
                    onClick={addStage}
                  >
                    Add stage
                  </Button>
                </Paper>
              </Stack>
            </Stack>
          </Box>
        )}

        <Typography variant="caption" color="text.secondary">
          Operations within a stage execute concurrently. The next stage starts
          after all operations in the current stage finish.
        </Typography>
      </Stack>
    </Box>
  )
}
