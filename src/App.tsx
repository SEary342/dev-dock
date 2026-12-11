import { useMemo, useRef, useState } from "react"
import {
  Alert,
  Badge,
  Box,
  Button,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Snackbar,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import CallSplitIcon from "@mui/icons-material/CallSplit"
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft"
import CloseIcon from "@mui/icons-material/Close"
import CodeIcon from "@mui/icons-material/Code"
import CreateNewFolderOutlinedIcon from "@mui/icons-material/CreateNewFolderOutlined"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import DriveFileMoveOutlinedIcon from "@mui/icons-material/DriveFileMoveOutlined"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined"
import MenuIcon from "@mui/icons-material/Menu"
import MoreVertIcon from "@mui/icons-material/MoreVert"
import PlayCircleOutlinedIcon from "@mui/icons-material/PlayCircleOutlined"
import SearchIcon from "@mui/icons-material/Search"
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined"
import TerminalOutlinedIcon from "@mui/icons-material/TerminalOutlined"
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined"
import ViewInArIcon from "@mui/icons-material/ViewInAr"
import { invoke } from "@tauri-apps/api/core"
import devdockIcon from "./assets/devdock-icon.png"
import { OperationsWorkspace } from "./components/OperationsWorkspace"
import { PtyDrawer } from "./components/PtyDrawer"
import {
  initialDevDockCheckPipeline,
  ProjectCheckPipelineDesigner,
  type CheckPipelineStage,
} from "./components/ProjectCheckPipelineDesigner"
import { DockerWorkspace } from "./components/DockerWorkspace"
import { RegisterOperationDialog } from "./components/RegisterOperationDialog"
import {
  AppSettingsView,
  ProjectSettingsPanel,
  ScriptLibraryView,
} from "./components/SecondaryViews"
import {
  initialContextGroups,
  initialGlobalSettings,
  initialLibraryScripts,
  initialOperations,
  initialRuns,
  initialWorkingContexts,
  type ContextGroup,
  type GlobalSettings,
  type LibraryScript,
  type Operation,
  type OperationArgValue,
  type TerminalRun,
  type WorkingContext,
} from "./workbenchData"

type ActiveArea = "project" | "scripts" | "docker" | "app-settings"
type ProjectTab = "operations" | "pipeline" | "settings"

const sidebarExpandedWidth = 248
const sidebarCollapsedWidth = 54

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [searchValue, setSearchValue] = useState("")
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [groups, setGroups] = useState<ContextGroup[]>(initialContextGroups)
  const [contexts, setContexts] = useState<WorkingContext[]>(initialWorkingContexts)
  const [activeContextId, setActiveContextId] = useState<string>(initialWorkingContexts[0].id)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    pinned: true,
    workspace: true,
  })
  const [groupDialog, setGroupDialog] = useState<
    { mode: "create" } | { mode: "rename"; group: ContextGroup } | null
  >(null)
  const [groupNameInput, setGroupNameInput] = useState("")
  const [groupMenu, setGroupMenu] = useState<{
    anchorEl: HTMLElement
    group: ContextGroup
  } | null>(null)
  const [contextMenu, setContextMenu] = useState<{
    anchorEl: HTMLElement
    context: WorkingContext
  } | null>(null)
  const [openEditorError, setOpenEditorError] = useState<string | null>(null)

  const [activeArea, setActiveArea] = useState<ActiveArea>("project")
  const [projectTab, setProjectTab] = useState<ProjectTab>("operations")

  const [operations, setOperations] = useState<Operation[]>(initialOperations)
  const [checkPipelines, setCheckPipelines] = useState<Record<string, CheckPipelineStage[]>>({
    "dev-dock": initialDevDockCheckPipeline,
  })
  const [registerDialogOpen, setRegisterDialogOpen] = useState(false)
  const [scripts, setScripts] = useState<LibraryScript[]>(initialLibraryScripts)
  const [selectedScriptId, setSelectedScriptId] = useState<string>(initialLibraryScripts[0].id)
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>(initialGlobalSettings)

  const [runs, setRuns] = useState<TerminalRun[]>(initialRuns)
  const [activeRunId, setActiveRunId] = useState<string>(initialRuns[0].id)
  const [ptyOpen, setPtyOpen] = useState(false)

  const activeContext = contexts.find((ctx) => ctx.id === activeContextId) ?? contexts[0]
  const activeCheckPipeline = checkPipelines[activeContext.repoName] ?? []

  const filteredContexts = useMemo(() => {
    const q = searchValue.trim().toLowerCase()
    if (!q) return contexts
    return contexts.filter(
      (ctx) =>
        ctx.label.toLowerCase().includes(q) ||
        ctx.repoName.toLowerCase().includes(q) ||
        ctx.branch.toLowerCase().includes(q) ||
        ctx.path.toLowerCase().includes(q),
    )
  }, [contexts, searchValue])

  const runningCount = runs.filter((run) => run.status === "running").length

  const selectContext = (contextId: string) => {
    setActiveContextId(contextId)
    setActiveArea("project")
  }

  const openContextInVSCode = async (context: WorkingContext) => {
    try {
      await invoke("open_repository_in_vscode", { path: context.path })
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error)
      setOpenEditorError(`Could not open ${context.label} in VS Code: ${details}`)
    }
  }

  const moveContextToGroup = (contextId: string, groupId: string) => {
    setContexts((prev) => prev.map((ctx) => (ctx.id === contextId ? { ...ctx, groupId } : ctx)))
    setExpandedGroups((prev) => ({ ...prev, [groupId]: true }))
    setContextMenu(null)
  }

  const openCreateGroupDialog = () => {
    setGroupNameInput("")
    setGroupDialog({ mode: "create" })
  }

  const openRenameGroupDialog = (group: ContextGroup) => {
    setGroupNameInput(group.name)
    setGroupDialog({ mode: "rename", group })
    setGroupMenu(null)
  }

  const saveGroupDialog = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = groupNameInput.trim()
    if (!trimmed || !groupDialog) return
    if (groupDialog.mode === "create") {
      const id = `group-${Date.now()}`
      setGroups((prev) => [...prev, { id, name: trimmed }])
      setExpandedGroups((prev) => ({ ...prev, [id]: true }))
    } else {
      setGroups((prev) =>
        prev.map((g) => (g.id === groupDialog.group.id ? { ...g, name: trimmed } : g)),
      )
    }
    setGroupDialog(null)
  }

  const deleteGroup = (groupId: string) => {
    if (groups.length <= 1) return
    const fallbackGroup = groups.find((g) => g.id !== groupId)
    if (!fallbackGroup) return
    setContexts((prev) =>
      prev.map((ctx) => (ctx.groupId === groupId ? { ...ctx, groupId: fallbackGroup.id } : ctx)),
    )
    setGroups((prev) => prev.filter((g) => g.id !== groupId))
    setGroupMenu(null)
  }

  const handleRegisterOperation = (operation: Operation) => {
    setOperations((prev) => [operation, ...prev])
  }

  const handleRemoveOperation = (operationId: string) => {
    setOperations((prev) => prev.filter((op) => op.id !== operationId))
  }

  const handleToggleOperationHidden = (operationId: string) => {
    setOperations((prev) =>
      prev.map((op) =>
        op.id === operationId && op.source === "discovered" ? { ...op, hidden: !op.hidden } : op,
      ),
    )
  }

  const handleRunOperation = (
    operation: Operation,
    _values: Record<string, OperationArgValue>,
    command: string,
  ) => {
    const newId = `run-${Date.now()}`
    const newRun: TerminalRun = {
      id: newId,
      operationId: operation.id,
      title: operation.name,
      contextId: activeContext.id,
      contextLabel: activeContext.label,
      branch: activeContext.branch,
      workingDir: activeContext.path,
      command,
      startedAt: new Date().toISOString(),
      status: "running",
      duration: "0.0s",
      lines: [
        `$ ${command}`,
        `[devdock] cwd: ${activeContext.path} (${activeContext.branch})`,
        operation.mode === "long-running"
          ? `Started ${operation.name} in managed PTY...`
          : `Running ${operation.name}...`,
      ],
    }

    setRuns((prev) => [newRun, ...prev])
    setActiveRunId(newId)
    if (globalSettings.autoExpandPtyOnRun) {
      setPtyOpen(true)
    }

    if (operation.mode === "one-shot") {
      window.setTimeout(() => {
        setRuns((prev) =>
          prev.map((run) =>
            run.id === newId && run.status === "running"
              ? {
                  ...run,
                  status: "success",
                  duration: "1.1s",
                  lines: [
                    ...run.lines,
                    `✓ ${operation.name} completed for ${activeContext.label}`,
                    "Done in 1.12s — exit code 0",
                  ],
                }
              : run,
          ),
        )
      }, 900)
    }
  }

  const handleRunAdHoc = (rawCommand: string) => {
    const newId = `run-${Date.now()}`
    const newRun: TerminalRun = {
      id: newId,
      title: rawCommand.split(" ")[0] || "Ad hoc",
      contextId: activeContext.id,
      contextLabel: activeContext.label,
      branch: activeContext.branch,
      workingDir: activeContext.path,
      command: rawCommand,
      startedAt: new Date().toISOString(),
      status: "running",
      duration: "0.0s",
      lines: [
        `$ ${rawCommand}`,
        `[devdock] ad hoc cwd: ${activeContext.path} (${activeContext.branch})`,
      ],
    }
    setRuns((prev) => [newRun, ...prev])
    setActiveRunId(newId)
    setPtyOpen(true)

    window.setTimeout(() => {
      setRuns((prev) =>
        prev.map((run) =>
          run.id === newId && run.status === "running"
            ? {
                ...run,
                status: "success",
                duration: "0.4s",
                lines: [...run.lines, "Done in 0.42s — exit code 0"],
              }
            : run,
        ),
      )
    }, 600)
  }

  const handleStopRun = (runId: string) => {
    setRuns((prev) =>
      prev.map((run) =>
        run.id === runId && run.status === "running"
          ? {
              ...run,
              status: "stopped",
              lines: [...run.lines, "! Process terminated by user (SIGTERM)"],
            }
          : run,
      ),
    )
  }

  const handleClearRun = (runId: string) => {
    setRuns((prev) => prev.map((run) => (run.id === runId ? { ...run, lines: [] } : run)))
  }

  const handleCloseRun = (runId: string) => {
    setRuns((prev) => {
      const next = prev.filter((run) => run.id !== runId)
      if (activeRunId === runId) {
        setActiveRunId(next[0]?.id ?? "")
      }
      return next
    })
  }

  const renderContextItem = (ctx: WorkingContext) => {
    const selected = activeArea === "project" && activeContext.id === ctx.id
    const isRunning = runs.some((run) => run.contextId === ctx.id && run.status === "running")

    const button = (
      <ListItemButton
        selected={selected}
        onClick={() => selectContext(ctx.id)}
        sx={{
          minHeight: sidebarOpen ? 40 : 38,
          py: 0.5,
          px: sidebarOpen ? 1 : 0,
          pr: sidebarOpen ? 10 : 0,
          justifyContent: sidebarOpen ? "flex-start" : "center",
          pl: sidebarOpen ? 1 : 0,
          width: "100%",
          minWidth: 0,
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: sidebarOpen ? 28 : 0,
            mr: sidebarOpen ? 1.25 : 0,
            justifyContent: "center",
            color: selected ? "primary.light" : "text.secondary",
          }}
        >
          <Badge
            color="info"
            variant="dot"
            invisible={!isRunning}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          >
            {ctx.isWorktree ? (
              <CallSplitIcon sx={{ fontSize: 21 }} />
            ) : (
              <FolderOutlinedIcon sx={{ fontSize: 21 }} />
            )}
          </Badge>
        </ListItemIcon>
        {sidebarOpen && (
          <ListItemText
            sx={{ minWidth: 0 }}
            primary={
              <Typography variant="body2" noWrap sx={{ fontWeight: selected ? 600 : 500 }}>
                {ctx.label}
              </Typography>
            }
            secondary={ctx.branch}
            slotProps={{
              secondary: {
                variant: "caption",
                noWrap: true,
                sx: { minWidth: 0, fontFamily: "monospace", fontSize: "0.68rem" },
              },
            }}
          />
        )}
      </ListItemButton>
    )

    return (
      <ListItem
        key={ctx.id}
        disablePadding
        sx={{
          position: "relative",
          minWidth: 0,
          mb: 0.25,
          "& .ctx-actions": { opacity: 0, transition: "opacity 120ms ease" },
          "&:hover .ctx-actions, &:focus-within .ctx-actions": { opacity: 1 },
        }}
      >
        {sidebarOpen ? (
          <>
            {button}
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                right: 4,
                transform: "translateY(-50%)",
                display: "flex",
                alignItems: "center",
                gap: 0.25,
                zIndex: 1,
              }}
            >
              <Tooltip title={`Open ${ctx.label} in VS Code`}>
                <IconButton
                  size="small"
                  className="ctx-actions"
                  aria-label={`Open ${ctx.label} in VS Code`}
                  onClick={(event) => {
                    event.stopPropagation()
                    void openContextInVSCode(ctx)
                  }}
                  sx={{ p: 0, width: 36, height: 36 }}
                >
                  <CodeIcon sx={{ fontSize: 24 }} />
                </IconButton>
              </Tooltip>
              <IconButton
                size="small"
                className="ctx-actions"
                aria-label={`Actions for ${ctx.label}`}
                onClick={(event) => {
                  event.stopPropagation()
                  setContextMenu({ anchorEl: event.currentTarget, context: ctx })
                }}
                sx={{ p: 0, width: 36, height: 36 }}
              >
                <MoreVertIcon sx={{ fontSize: 24 }} />
              </IconButton>
            </Box>
          </>
        ) : (
          <Tooltip
            title={`${ctx.label} (${ctx.branch}) — ${ctx.path}`}
            placement="right"
            disableInteractive
          >
            {button}
          </Tooltip>
        )}
      </ListItem>
    )
  }

  return (
    <Box
      sx={{
        display: "flex",
        height: "100vh",
        width: "100vw",
        overflow: "hidden",
        bgcolor: "background.default",
      }}
    >
      {/* Left Navigation Sidebar */}
      <Box
        component="nav"
        aria-label="Workspace navigation"
        sx={{
          width: sidebarOpen ? sidebarExpandedWidth : sidebarCollapsedWidth,
          flexShrink: 0,
          borderRight: 1,
          borderColor: "divider",
          bgcolor: "background.paper",
          display: "flex",
          flexDirection: "column",
          transition: "width 160ms ease",
          overflow: "hidden",
        }}
      >
        {/* Integrated Brand Header */}
        <Box
          sx={{
            height: 44,
            px: sidebarOpen ? 1.25 : 0.75,
            display: "flex",
            alignItems: "center",
            justifyContent: sidebarOpen ? "space-between" : "center",
            borderBottom: 1,
            borderColor: "divider",
            flexShrink: 0,
          }}
        >
          {sidebarOpen ? (
            <>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                <Box
                  component="img"
                  src={devdockIcon}
                  alt="DevDock"
                  sx={{
                    width: 26,
                    height: 26,
                    flexShrink: 0,
                  }}
                />
                <Typography variant="subtitle2" noWrap sx={{ letterSpacing: "0.02em" }}>
                  DevDock
                </Typography>
              </Box>
              <Tooltip title="Collapse sidebar">
                <IconButton
                  size="small"
                  aria-label="Collapse sidebar"
                  onClick={() => setSidebarOpen(false)}
                >
                  <ChevronLeftIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          ) : (
            <Tooltip title="Expand sidebar" placement="right">
              <IconButton
                size="small"
                aria-label="Expand sidebar"
                onClick={() => setSidebarOpen(true)}
                sx={{ p: 0.5 }}
              >
                <MenuIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        {/* Search Repositories & Worktrees + New Group */}
        <Box sx={{ p: 1, borderBottom: 1, borderColor: "divider", flexShrink: 0 }}>
          {sidebarOpen ? (
            <Box sx={{ display: "flex", gap: 0.5, alignItems: "center" }}>
              <TextField
                fullWidth
                size="small"
                inputRef={searchInputRef}
                placeholder="Filter repos & worktrees..."
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                slotProps={{
                  htmlInput: { "aria-label": "Filter repositories and worktrees" },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                      </InputAdornment>
                    ),
                    endAdornment: searchValue ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label="Clear filter"
                          onClick={() => setSearchValue("")}
                          sx={{ p: 0.25 }}
                        >
                          <CloseIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </InputAdornment>
                    ) : undefined,
                  },
                }}
              />
              <Tooltip title="New custom group">
                <IconButton
                  size="small"
                  aria-label="Create custom group"
                  onClick={openCreateGroupDialog}
                  sx={{
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 1,
                    width: 30,
                    height: 30,
                    flexShrink: 0,
                  }}
                >
                  <CreateNewFolderOutlinedIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            </Box>
          ) : (
            <Tooltip title="Filter repositories" placement="right">
              <IconButton
                size="small"
                aria-label="Filter repositories"
                onClick={() => {
                  setSidebarOpen(true)
                  window.setTimeout(() => searchInputRef.current?.focus(), 180)
                }}
                sx={{ width: "100%" }}
              >
                <SearchIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        {/* Projects & Worktrees List */}
        <Box
          sx={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", px: 0.75, py: 0.75 }}
        >
          {sidebarOpen ? (
            groups.map((group) => {
              const items = filteredContexts.filter((ctx) => ctx.groupId === group.id)
              if (searchValue.trim() && items.length === 0) return null
              const isExpanded = expandedGroups[group.id] ?? true

              return (
                <Box key={group.id} sx={{ mb: 1 }}>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      "& .group-actions": { opacity: 0, transition: "opacity 120ms ease" },
                      "&:hover .group-actions, &:focus-within .group-actions": { opacity: 1 },
                    }}
                  >
                    <ListItemButton
                      onClick={() =>
                        setExpandedGroups((prev) => ({
                          ...prev,
                          [group.id]: !isExpanded,
                        }))
                      }
                      sx={{ py: 0.35, px: 1, minHeight: 28, flex: 1 }}
                    >
                      <Typography variant="overline" color="text.secondary" noWrap sx={{ flex: 1 }}>
                        {group.name} ({items.length})
                      </Typography>
                      {isExpanded ? (
                        <ExpandLessIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                      ) : (
                        <ExpandMoreIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                      )}
                    </ListItemButton>
                    <IconButton
                      size="small"
                      className="group-actions"
                      aria-label={`Manage group ${group.name}`}
                      onClick={(event) => setGroupMenu({ anchorEl: event.currentTarget, group })}
                      sx={{ p: 0.25, mr: 0.25 }}
                    >
                      <MoreVertIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </Box>
                  <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                    <List dense disablePadding sx={{ mt: 0.25 }}>
                      {items.length > 0 ? (
                        items.map(renderContextItem)
                      ) : (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block", px: 1.25, py: 0.5, fontStyle: "italic" }}
                        >
                          Empty group — use item menu to move repos here
                        </Typography>
                      )}
                    </List>
                  </Collapse>
                </Box>
              )
            })
          ) : (
            <List dense disablePadding>
              {filteredContexts.map(renderContextItem)}
            </List>
          )}

          {sidebarOpen && filteredContexts.length === 0 && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", px: 1, py: 2 }}
            >
              No matching repositories or worktrees.
            </Typography>
          )}
        </Box>

        <Divider />

        {/* Global Navigation Footer */}
        <List dense sx={{ p: 0.75, flexShrink: 0 }}>
          <ListItem disablePadding sx={{ mb: 0.25 }}>
            <Tooltip title={sidebarOpen ? "" : "Docker"} placement="right" disableInteractive>
              <ListItemButton
                selected={activeArea === "docker"}
                onClick={() => setActiveArea("docker")}
                sx={{
                  minHeight: 34,
                  px: sidebarOpen ? 1 : 0,
                  justifyContent: sidebarOpen ? "flex-start" : "center",
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: 0,
                    mr: sidebarOpen ? 1.25 : 0,
                    justifyContent: "center",
                    color: activeArea === "docker" ? "primary.light" : "text.secondary",
                  }}
                >
                  <ViewInArIcon sx={{ fontSize: 17 }} />
                </ListItemIcon>
                {sidebarOpen && (
                  <ListItemText primary="Docker" slotProps={{ primary: { variant: "body2" } }} />
                )}
              </ListItemButton>
            </Tooltip>
          </ListItem>

          <ListItem disablePadding sx={{ mb: 0.25 }}>
            <Tooltip
              title={sidebarOpen ? "" : "Script Library"}
              placement="right"
              disableInteractive
            >
              <ListItemButton
                selected={activeArea === "scripts"}
                onClick={() => setActiveArea("scripts")}
                sx={{
                  minHeight: 34,
                  px: sidebarOpen ? 1 : 0,
                  justifyContent: sidebarOpen ? "flex-start" : "center",
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: 0,
                    mr: sidebarOpen ? 1.25 : 0,
                    justifyContent: "center",
                    color: activeArea === "scripts" ? "primary.light" : "text.secondary",
                  }}
                >
                  <CodeIcon sx={{ fontSize: 17 }} />
                </ListItemIcon>
                {sidebarOpen && (
                  <ListItemText
                    primary="Script Library"
                    slotProps={{ primary: { variant: "body2" } }}
                  />
                )}
                {sidebarOpen && <Chip label={scripts.length} variant="outlined" />}
              </ListItemButton>
            </Tooltip>
          </ListItem>

          <ListItem disablePadding>
            <Tooltip title={sidebarOpen ? "" : "App Settings"} placement="right" disableInteractive>
              <ListItemButton
                selected={activeArea === "app-settings"}
                onClick={() => setActiveArea("app-settings")}
                sx={{
                  minHeight: 34,
                  px: sidebarOpen ? 1 : 0,
                  justifyContent: sidebarOpen ? "flex-start" : "center",
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: 0,
                    mr: sidebarOpen ? 1.25 : 0,
                    justifyContent: "center",
                    color: activeArea === "app-settings" ? "primary.light" : "text.secondary",
                  }}
                >
                  <SettingsOutlinedIcon sx={{ fontSize: 17 }} />
                </ListItemIcon>
                {sidebarOpen && (
                  <ListItemText
                    primary="App Settings"
                    slotProps={{ primary: { variant: "body2" } }}
                  />
                )}
              </ListItemButton>
            </Tooltip>
          </ListItem>
        </List>
      </Box>

      {/* Main Content + Collapsible PTY Drawer */}
      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Compact Context Bar */}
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
                  onClick={() => void openContextInVSCode(activeContext)}
                >
                  Open in VS Code
                </Button>
                <Tabs
                  value={projectTab}
                  onChange={(_, value: ProjectTab) => setProjectTab(value)}
                  sx={{ minHeight: 36 }}
                >
                  <Tab
                    value="operations"
                    icon={<PlayCircleOutlinedIcon sx={{ fontSize: 16 }} />}
                    iconPosition="start"
                    label="Operations"
                  />
                  <Tab value="pipeline" label="Check Pipeline" />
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
                    onClick={() => setPtyOpen((prev) => !prev)}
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
                    ? globalSettings.scriptLibraryPath
                    : activeArea === "docker"
                      ? "Local containers, Compose projects & images"
                      : "User-level configuration & global scripts"}
                </Typography>
              </Box>

              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Button size="small" variant="outlined" onClick={() => setActiveArea("project")}>
                  Back to {activeContext.label}
                </Button>
                <Button
                  size="small"
                  variant={ptyOpen ? "contained" : "outlined"}
                  color={runningCount > 0 ? "info" : "inherit"}
                  startIcon={<TerminalOutlinedIcon fontSize="small" />}
                  onClick={() => setPtyOpen((prev) => !prev)}
                >
                  PTY{runningCount > 0 ? ` (${runningCount})` : ""}
                </Button>
              </Box>
            </>
          )}
        </Box>

        {/* Primary View Content */}
        <Box sx={{ flex: 1, minHeight: 0, display: "flex", overflow: "hidden" }}>
          {activeArea === "docker" && <DockerWorkspace />}

          {activeArea === "project" && projectTab === "operations" && (
            <OperationsWorkspace
              context={activeContext}
              operations={operations}
              scripts={scripts}
              scriptLibraryPath={globalSettings.scriptLibraryPath}
              uvBinary={globalSettings.uvBinary}
              confirmModifyingOps={globalSettings.confirmModifyingOps}
              runs={runs}
              onRunOperation={handleRunOperation}
              onStopRun={handleStopRun}
              onInspectScript={(scriptId) => {
                setSelectedScriptId(scriptId)
                setActiveArea("scripts")
              }}
              onOpenRegisterDialog={() => setRegisterDialogOpen(true)}
              onRemoveOperation={handleRemoveOperation}
              onToggleHidden={handleToggleOperationHidden}
            />
          )}

          {activeArea === "project" && projectTab === "settings" && (
            <ProjectSettingsPanel
              context={activeContext}
              groups={groups}
              operations={operations}
              onChangeGroup={moveContextToGroup}
              onOpenRegisterDialog={() => setRegisterDialogOpen(true)}
              onRemoveOperation={handleRemoveOperation}
            />
          )}

          {activeArea === "project" && projectTab === "pipeline" && (
            <ProjectCheckPipelineDesigner
              context={activeContext}
              operations={operations}
              stages={activeCheckPipeline}
              onChangeStages={(stages) =>
                setCheckPipelines((prev) => ({
                  ...prev,
                  [activeContext.repoName]: stages,
                }))
              }
            />
          )}

          {activeArea === "scripts" && (
            <ScriptLibraryView
              scripts={scripts}
              operations={operations}
              selectedScriptId={selectedScriptId}
              scriptLibraryPath={globalSettings.scriptLibraryPath}
              onSelectScript={setSelectedScriptId}
              onAddScript={(created) => setScripts((prev) => [created, ...prev])}
              onOpenGlobalSettings={() => setActiveArea("app-settings")}
            />
          )}

          {activeArea === "app-settings" && (
            <AppSettingsView settings={globalSettings} onUpdateSettings={setGlobalSettings} />
          )}
        </Box>

        {/* Collapsible PTY Drawer */}
        <PtyDrawer
          open={ptyOpen}
          onToggleOpen={() => setPtyOpen((prev) => !prev)}
          runs={runs}
          activeRunId={activeRunId}
          onSelectRun={setActiveRunId}
          onStopRun={handleStopRun}
          onClearRun={handleClearRun}
          onCloseRun={handleCloseRun}
          activeContext={activeContext}
          onRunAdHoc={handleRunAdHoc}
        />
      </Box>

      <Snackbar
        open={Boolean(openEditorError)}
        autoHideDuration={6000}
        onClose={() => setOpenEditorError(null)}
      >
        <Alert severity="error" onClose={() => setOpenEditorError(null)}>
          {openEditorError}
        </Alert>
      </Snackbar>

      {/* Group management menu */}
      <Menu
        anchorEl={groupMenu?.anchorEl ?? null}
        open={Boolean(groupMenu)}
        onClose={() => setGroupMenu(null)}
      >
        <MenuItem onClick={() => groupMenu && openRenameGroupDialog(groupMenu.group)}>
          <ListItemIcon>
            <EditOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Rename group
        </MenuItem>
        <MenuItem
          disabled={groups.length <= 1}
          onClick={() => groupMenu && deleteGroup(groupMenu.group.id)}
        >
          <ListItemIcon>
            <DeleteOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Delete group
        </MenuItem>
      </Menu>

      {/* Repo / worktree context menu */}
      <Menu
        anchorEl={contextMenu?.anchorEl ?? null}
        open={Boolean(contextMenu)}
        onClose={() => setContextMenu(null)}
      >
        <MenuItem
          onClick={() => {
            if (contextMenu) {
              setActiveContextId(contextMenu.context.id)
              setActiveArea("project")
              setProjectTab("operations")
              setRegisterDialogOpen(true)
            }
            setContextMenu(null)
          }}
        >
          <ListItemIcon>
            <AddIcon fontSize="small" />
          </ListItemIcon>
          Register script in {contextMenu?.context.repoName}
        </MenuItem>
        <Divider />
        {groups
          .filter((group) => group.id !== contextMenu?.context.groupId)
          .map((group) => (
            <MenuItem
              key={group.id}
              onClick={() => contextMenu && moveContextToGroup(contextMenu.context.id, group.id)}
            >
              <ListItemIcon>
                <DriveFileMoveOutlinedIcon fontSize="small" />
              </ListItemIcon>
              Move to {group.name}
            </MenuItem>
          ))}
      </Menu>

      {/* Create / Rename Group Dialog */}
      <Dialog
        open={Boolean(groupDialog)}
        onClose={() => setGroupDialog(null)}
        maxWidth="xs"
        fullWidth
      >
        <Box component="form" onSubmit={saveGroupDialog}>
          <DialogTitle>
            {groupDialog?.mode === "rename" ? "Rename Group" : "New Custom Group"}
          </DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              fullWidth
              size="small"
              margin="dense"
              label="Group Name"
              placeholder="e.g. Client Services"
              value={groupNameInput}
              onChange={(event) => setGroupNameInput(event.target.value)}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setGroupDialog(null)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={!groupNameInput.trim()}>
              {groupDialog?.mode === "rename" ? "Save" : "Create"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Register Script / Operation Dialog */}
      <RegisterOperationDialog
        open={registerDialogOpen}
        onClose={() => setRegisterDialogOpen(false)}
        context={activeContext}
        scripts={scripts}
        scriptLibraryPath={globalSettings.scriptLibraryPath}
        onRegister={handleRegisterOperation}
      />
    </Box>
  )
}

export default App
