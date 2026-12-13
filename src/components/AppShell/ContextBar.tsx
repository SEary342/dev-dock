import { Box, Button, Chip, Divider, Tab, Tabs, Tooltip, Typography } from "@mui/material"
import CallSplitIcon from "@mui/icons-material/CallSplit"
import CodeIcon from "@mui/icons-material/Code"
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined"
import PlayCircleOutlinedIcon from "@mui/icons-material/PlayCircleOutlined"
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined"
import TerminalOutlinedIcon from "@mui/icons-material/TerminalOutlined"
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined"
import ViewInArIcon from "@mui/icons-material/ViewInAr"
import RepositoryTypeChips from "../RepositoryTypeChips"
import type { ContextBarProps, ProjectTab } from "./types"

export default function ContextBar({
  activeArea,
  activeContext,
  projectTab,
  ptyOpen,
  runningCount,
  scriptLibraryPath,
  onOpenContext,
  onProjectTabChange,
  onTogglePty,
  onSetActiveArea,
}: ContextBarProps) {
  return (
    <Box
      sx={{
        height: 44,
        flexShrink: 0,
        px: 2,
        borderBottom: 1,
        borderColor: "divider",
        bgcolor: "background.paper",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1.5,
      }}
    >
      {activeArea === "project" ? (
        <>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              minWidth: 0,
              flex: "1 1 auto",
            }}
          >
            {activeContext.isWorktree ? (
              <CallSplitIcon fontSize="small" color="info" />
            ) : (
              <FolderOutlinedIcon fontSize="small" color="primary" />
            )}
            <Typography variant="subtitle1" noWrap sx={{ minWidth: 0, flexShrink: 1 }}>
              {activeContext.label}
            </Typography>
            <Chip
              label={activeContext.branch}
              variant="outlined"
              color={activeContext.isWorktree ? "info" : "default"}
              sx={{
                flexShrink: 1,
                maxWidth: 180,
                fontFamily: "monospace",
                "& .MuiChip-label": { overflow: "hidden", textOverflow: "ellipsis" },
              }}
            />
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                flexShrink: 0,
              }}
            >
              <RepositoryTypeChips types={activeContext.repoTypes} />
            </Box>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{
                maxWidth: 220,
                minWidth: 0,
                flexShrink: 1,
                fontFamily: "monospace",
                display: { xs: "none", xl: "block" },
              }}
            >
              {activeContext.path}
            </Typography>
          </Box>

          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 1,
              flexShrink: 0,
            }}
          >
            <Button
              size="small"
              variant="outlined"
              startIcon={<CodeIcon fontSize="small" />}
              onClick={() => void onOpenContext(activeContext)}
            >
              Open in VS Code
            </Button>
            <Tabs
              value={projectTab}
              onChange={(_, value: ProjectTab) => onProjectTabChange(value)}
              sx={{ minHeight: 36 }}
            >
              <Tab
                value="operations"
                icon={<PlayCircleOutlinedIcon sx={{ fontSize: 16 }} />}
                iconPosition="start"
                label="Operations"
              />
              <Tab value="pipeline" label="Dev Pipeline" />
              <Tab
                value="settings"
                icon={<TuneOutlinedIcon sx={{ fontSize: 16 }} />}
                iconPosition="start"
                label="Project Settings"
              />
            </Tabs>
            <Divider orientation="vertical" flexItem sx={{ my: 1 }} />
            <Tooltip title={ptyOpen ? "Hide PTY drawer" : "Show PTY drawer"}>
              <Button
                size="small"
                variant={ptyOpen ? "contained" : "outlined"}
                color={runningCount > 0 ? "info" : "inherit"}
                startIcon={<TerminalOutlinedIcon fontSize="small" />}
                onClick={onTogglePty}
              >
                PTY{runningCount > 0 ? ` (${runningCount})` : ""}
              </Button>
            </Tooltip>
          </Box>
        </>
      ) : (
        <>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            {activeArea === "scripts" ? (
              <CodeIcon fontSize="small" color="info" />
            ) : activeArea === "docker" ? (
              <ViewInArIcon fontSize="small" color="primary" />
            ) : (
              <SettingsOutlinedIcon fontSize="small" color="primary" />
            )}
            <Typography variant="subtitle1" noWrap>
              {activeArea === "scripts"
                ? "Script Library"
                : activeArea === "docker"
                  ? "Docker"
                  : "App Settings"}
            </Typography>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{ fontFamily: "monospace" }}
            >
              {activeArea === "scripts"
                ? scriptLibraryPath
                : activeArea === "docker"
                  ? "Local containers, Compose projects & images"
                  : "User-level configuration & global scripts"}
            </Typography>
          </Box>

          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Button size="small" variant="outlined" onClick={() => onSetActiveArea("project")}>
              Back to {activeContext.label}
            </Button>
            <Button
              size="small"
              variant={ptyOpen ? "contained" : "outlined"}
              color={runningCount > 0 ? "info" : "inherit"}
              startIcon={<TerminalOutlinedIcon fontSize="small" />}
              onClick={onTogglePty}
            >
              PTY{runningCount > 0 ? ` (${runningCount})` : ""}
            </Button>
          </Box>
        </>
      )}
    </Box>
  )
}
