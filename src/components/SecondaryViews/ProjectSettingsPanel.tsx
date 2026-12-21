import { useState } from "react"
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import { discoveryOriginLabels, operationSourceLabels } from "../../config"
import FileTypeBreakdown from "../FileTypeBreakdown"
import RepositoryTypeChips from "../RepositoryTypeChips"
import type { ProjectSettingsPanelProps } from "./types"

export default function ProjectSettingsPanel({
  context,
  groups,
  operations,
  onChangeGroup,
  onOpenRegisterDialog,
  onRemoveOperation,
  onChangeTrust,
}: ProjectSettingsPanelProps) {
  const [envOverride, setEnvOverride] = useState("RUST_LOG=info")
  const selectedGroupId = groups.some((group) => group.id === context.groupId)
    ? context.groupId
    : ""
  const repoOperations = operations.filter(
    (operation) => !operation.ownerRepo || operation.ownerRepo === context.repoName,
  )

  return (
    <Box sx={{ p: 2, overflow: "auto", flex: 1, minHeight: 0 }}>
      <Stack spacing={2} sx={{ maxWidth: 820 }}>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 2,
              mb: 1.5,
            }}
          >
            <Box>
              <Typography variant="subtitle1">Working Context</Typography>
              <Typography variant="caption" color="text.secondary">
                Each Git repository and worktree runs operations in its own working directory.
              </Typography>
            </Box>
            <TextField
              select
              size="small"
              label="Sidebar Group"
              value={selectedGroupId}
              onChange={(event) => onChangeGroup(context.id, event.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                select: { displayEmpty: true },
              }}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="">Ungrouped</MenuItem>
              {groups.map((group) => (
                <MenuItem key={group.id} value={group.id}>
                  {group.name}
                </MenuItem>
              ))}
            </TextField>
          </Box>
          <Divider sx={{ mb: 1.5 }} />
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "150px 1fr" },
              rowGap: 1,
              columnGap: 2,
              alignItems: "center",
            }}
          >
            <Typography variant="caption" color="text.secondary">
              Context Type
            </Typography>
            <Box>
              <Chip
                label={context.isWorktree ? "Git Worktree" : "Primary Repository"}
                color={context.isWorktree ? "info" : "default"}
                variant="outlined"
              />
            </Box>

            <Typography variant="caption" color="text.secondary">
              Working Directory
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
              {context.path}
            </Typography>

            <Typography variant="caption" color="text.secondary">
              Common Git Dir
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
              {context.commonGitDir}
            </Typography>

            <Typography variant="caption" color="text.secondary">
              Branch
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
              {context.branch}
            </Typography>

            <Typography variant="caption" color="text.secondary">
              Repository Types
            </Typography>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
              <RepositoryTypeChips types={context.repoTypes} />
            </Box>
          </Box>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="subtitle1" gutterBottom>
            File Type Breakdown
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
            Percentage of files found outside generated dependencies and build directories.
          </Typography>

          <FileTypeBreakdown fileTypes={context.fileTypes} />
        </Paper>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={1}>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 2,
              }}
            >
              <Box>
                <Typography variant="subtitle1">Repository Trust</Typography>
                <Typography variant="caption" color="text.secondary">
                  Trust allows operations and scripts to execute in this repository.
                </Typography>
              </Box>
              <Button
                variant={context.trusted ? "outlined" : "contained"}
                color={context.trusted ? "inherit" : "warning"}
                onClick={() => onChangeTrust(context.id, !context.trusted)}
              >
                {context.trusted ? "Untrust Repository" : "Trust Repository"}
              </Button>
            </Box>
            {!context.trusted && (
              <Typography variant="body2" color="warning.main">
                Operations are disabled until this repository is trusted.
              </Typography>
            )}
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="subtitle1" gutterBottom>
            Environment Overrides
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
            Applied to operations and ad hoc commands launched in {context.label}. Non-invasive:
            stored in user config, never written into the repository.
          </Typography>
          <TextField
            fullWidth
            multiline
            minRows={2}
            size="small"
            value={envOverride}
            onChange={(event) => setEnvOverride(event.target.value)}
            slotProps={{
              htmlInput: {
                "aria-label": "Context environment overrides",
                style: { fontFamily: "monospace", fontSize: 12 },
              },
            }}
          />
        </Paper>

        <Paper variant="outlined" sx={{ p: 2 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              mb: 1,
            }}
          >
            <Typography variant="subtitle1">Registered Operations & Scripts</Typography>
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon fontSize="small" />}
              onClick={onOpenRegisterDialog}
            >
              Register Script
            </Button>
          </Box>
          <List dense disablePadding>
            {repoOperations.map((operation) => (
              <ListItem
                key={operation.id}
                divider
                disableGutters
                secondaryAction={
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    <Chip
                      label={
                        operation.source === "discovered" && operation.discoveredFrom
                          ? `Auto: ${discoveryOriginLabels[operation.discoveredFrom]}`
                          : operation.ownerRepo
                            ? `${operationSourceLabels[operation.source]} (${operation.ownerRepo})`
                            : `${operationSourceLabels[operation.source]} (Shared)`
                      }
                      variant="outlined"
                    />
                    {operation.ownerRepo && operation.source !== "discovered" && (
                      <IconButton
                        size="small"
                        aria-label={`Unregister ${operation.name}`}
                        onClick={() => onRemoveOperation(operation.id)}
                      >
                        <DeleteOutlinedIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                }
              >
                <ListItemText
                  primary={operation.name}
                  secondary={`${operation.presets.length} preset${operation.presets.length === 1 ? "" : "s"} • ${operation.mode}`}
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      </Stack>
    </Box>
  )
}
