import { useState } from "react"
import {
  Box,
  Button,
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
import ReplayIcon from "@mui/icons-material/Replay"
import TerminalIcon from "@mui/icons-material/Terminal"
import StatusChip from "./StatusChip"
import type { JobStatus, StageCardProps, StageStatus } from "./types"

function jobDotColor(status: JobStatus): string {
  switch (status) {
    case "passed":
      return "success.main"
    case "failed":
      return "error.main"
    case "cancelled":
      return "warning.main"
    case "running":
      return "info.main"
    default:
      return "action.disabled"
  }
}

export default function StageCard({
  stage,
  index,
  operations,
  isRunning,
  stageRun,
  onRename,
  onRemove,
  onAddJob,
  onUpdateJob,
  onRemoveJob,
  onRetryStage,
  onRetryJob,
  onInspectJobOutput,
}: StageCardProps) {
  const [isEditing, setIsEditing] = useState(false)
  const stageStatus: StageStatus = stageRun?.status ?? "ready"
  const stageAction = stageStatus === "ready" ? "Run" : "Retry"
  const canStageAction =
    stageStatus === "ready" ||
    stageStatus === "passed" ||
    stageStatus === "failed" ||
    stageStatus === "cancelled" ||
    stageStatus === "skipped"

  return (
    <Paper
      variant="outlined"
      sx={{
        width: { xs: "100%", md: 340 },
        flexShrink: 0,
        overflow: "hidden",
        borderColor:
          stageStatus === "running"
            ? "primary.main"
            : stageStatus === "failed"
              ? "error.main"
              : "divider",
        transition: "border-color 150ms ease",
      }}
    >
      <Box sx={{ px: 1.5, py: 1.25 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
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

          {canStageAction && (
            <Tooltip title={`${stageAction} stage`}>
              <span>
                <IconButton
                  size="small"
                  disabled={isRunning}
                  onClick={onRetryStage}
                  aria-label={`${stageAction} ${stage.name}`}
                >
                  <ReplayIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </span>
            </Tooltip>
          )}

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

      {stageStatus === "running" && <LinearProgress sx={{ height: 2 }} />}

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
            const jobRun = stageRun?.jobs.find((item) => item.jobId === job.id)
            const jobStatus: JobStatus = jobRun?.status ?? "ready"
            const jobAction = jobStatus === "ready" ? "Run" : "Retry"
            const canJobAction =
              jobStatus === "ready" ||
              jobStatus === "passed" ||
              jobStatus === "failed" ||
              jobStatus === "cancelled" ||
              jobStatus === "skipped"
            const hasOperation = operations.some((op) => op.id === job.operationId)
            const operationName =
              operations.find((operation) => operation.id === job.operationId)?.name ??
              job.operationId

            return (
              <Box key={job.id}>
                {jobIndex > 0 && <Divider sx={{ my: 0.75 }} />}

                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      flexShrink: 0,
                      bgcolor: jobDotColor(jobStatus),
                    }}
                  />

                  <TextField
                    select
                    variant="standard"
                    size="small"
                    fullWidth
                    value={job.operationId}
                    disabled={!isEditing || isRunning}
                    onChange={(event) => onUpdateJob(job.id, event.target.value)}
                    slotProps={{
                      htmlInput: { "aria-label": "Check operation" },
                    }}
                    sx={{
                      minWidth: 0,
                      "& .MuiInputBase-root": { fontSize: "0.85rem" },
                    }}
                  >
                    {!hasOperation && (
                      <MenuItem value={job.operationId} disabled>
                        {job.operationId} (unavailable)
                      </MenuItem>
                    )}
                    {operations.map((operation) => (
                      <MenuItem key={operation.id} value={operation.id}>
                        {operation.name}
                      </MenuItem>
                    ))}
                  </TextField>

                  <StatusChip status={jobStatus} />

                  {canJobAction && (
                    <Tooltip title={`${jobAction} job`}>
                      <IconButton
                        size="small"
                        disabled={isRunning}
                        onClick={() => onRetryJob(job.id)}
                        aria-label={`${jobAction} ${jobRun?.operationName ?? operationName}`}
                      >
                        <ReplayIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Tooltip>
                  )}

                  {jobRun?.processRunId && (
                    <Tooltip title="View job output">
                      <IconButton
                        size="small"
                        onClick={() => onInspectJobOutput(jobRun.processRunId!)}
                        aria-label={`View output for ${jobRun.operationName}`}
                      >
                        <TerminalIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </Tooltip>
                  )}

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

                {(jobRun?.errorSummary ||
                  (jobRun?.exitCode !== undefined && jobRun.exitCode !== 0)) && (
                  <Typography
                    variant="caption"
                    color={jobStatus === "cancelled" ? "warning.main" : "error.main"}
                    sx={{ display: "block", pl: 2, pt: 0.25 }}
                  >
                    {jobRun.errorSummary ?? `Exited with code ${jobRun.exitCode}`}
                  </Typography>
                )}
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
