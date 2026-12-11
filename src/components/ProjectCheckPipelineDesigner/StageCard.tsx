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
import StatusChip from "./StatusChip"
import type { StageCardProps } from "./types"
import { getStageStatus } from "./utils"

export default function StageCard({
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
  const stageStatus = getStageStatus(index, pipelineRun)

  return (
    <Paper
      variant="outlined"
      sx={{
        width: { xs: "100%", md: 320 },
        flexShrink: 0,
        overflow: "hidden",
        borderColor: stageStatus === "running" ? "primary.main" : "divider",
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
            const jobStatus = pipelineRun?.jobs[job.id] ?? "ready"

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
                    onChange={(event) => onUpdateJob(job.id, event.target.value)}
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
