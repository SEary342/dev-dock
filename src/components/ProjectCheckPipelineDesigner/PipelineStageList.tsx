import { Box, Button, Paper, Stack, Typography } from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import StageCard from "./StageCard"
import { getStageRun } from "./utils"
import type { Operation, PipelineRun, PipelineStage } from "../../types"

type PipelineStageListProps = {
  stages: PipelineStage[]
  operations: Operation[]
  isRunning: boolean
  pipelineRun: PipelineRun | null
  onAddStage: () => void
  onRenameStage: (stageId: string, name: string) => void
  onRemoveStage: (stageId: string) => void
  onAddJob: (stageId: string) => void
  onUpdateJob: (stageId: string, jobId: string, operationId: string) => void
  onRemoveJob: (stageId: string, jobId: string) => void
  onRetryStage: (stageId: string) => void
  onRetryJob: (stageId: string, jobId: string) => void
  onInspectJobOutput: (processRunId: string) => void
}

export default function PipelineStageList({
  stages,
  operations,
  isRunning,
  pipelineRun,
  onAddStage,
  onRenameStage,
  onRemoveStage,
  onAddJob,
  onUpdateJob,
  onRemoveJob,
  onRetryStage,
  onRetryJob,
  onInspectJobOutput,
}: PipelineStageListProps) {
  if (stages.length === 0) {
    return (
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
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Add a stage to start building your dev pipeline.
        </Typography>
        <Button variant="outlined" startIcon={<AddIcon />} onClick={onAddStage}>
          Add first stage
        </Button>
      </Box>
    )
  }

  return (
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
              operations={operations}
              isRunning={isRunning}
              stageRun={getStageRun(stage.id, pipelineRun)}
              onRename={(name) => onRenameStage(stage.id, name)}
              onRemove={() => onRemoveStage(stage.id)}
              onAddJob={() => onAddJob(stage.id)}
              onUpdateJob={(jobId, operationId) => onUpdateJob(stage.id, jobId, operationId)}
              onRemoveJob={(jobId) => onRemoveJob(stage.id, jobId)}
              onRetryStage={() => onRetryStage(stage.id)}
              onRetryJob={(jobId) => onRetryJob(stage.id, jobId)}
              onInspectJobOutput={onInspectJobOutput}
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
              onClick={onAddStage}
            >
              Add stage
            </Button>
          </Paper>
        </Stack>
      </Stack>
    </Box>
  )
}
