import { useMemo, useRef, useState } from "react"
import {
  Badge,
  Box,
  Button,
  Chip,
  Collapse,
  Divider,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import CallSplitIcon from "@mui/icons-material/CallSplit"
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft"
import CloseIcon from "@mui/icons-material/Close"
import CodeIcon from "@mui/icons-material/Code"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined"
import MenuIcon from "@mui/icons-material/Menu"
import PlayCircleOutlinedIcon from "@mui/icons-material/PlayCircleOutlined"
import SearchIcon from "@mui/icons-material/Search"
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined"
import TerminalOutlinedIcon from "@mui/icons-material/TerminalOutlined"
import TuneOutlinedIcon from "@mui/icons-material/TuneOutlined"
import devdockIcon from "./assets/devdock-icon.png"
import { OperationsWorkspace } from "./components/OperationsWorkspace"
import { PtyDrawer } from "./components/PtyDrawer"
import {
  AppSettingsView,
  ProjectSettingsPanel,
  ScriptLibraryView,
} from "./components/SecondaryViews"
import {
  contextGroups,
  initialGlobalSettings,
  initialLibraryScripts,
  initialOperations,
  initialRuns,
  initialWorkingContexts,
  type GlobalSettings,
  type LibraryScript,
  type Operation,
  type OperationArgValue,
  type TerminalRun,
  type WorkingContext,
} from "./workbenchData"

type ActiveArea = "project" | "scripts" | "app-settings"
type ProjectTab = "operations" | "settings"

const sidebarExpandedWidth = 248
const sidebarCollapsedWidth = 54

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [searchValue, setSearchValue] = useState("")
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [contexts, setContexts] = useState<WorkingContext[]>(initialWorkingContexts)
  const [activeContextId, setActiveContextId] = useState<string>(initialWorkingContexts[0].id)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    pinned: true,
    workspace: true,
  })

  const [activeArea, setActiveArea] = useState<ActiveArea>("project")
  const [projectTab, setProjectTab] = useState<ProjectTab>("operations")

  const [scripts, setScripts] = useState<LibraryScript[]>(initialLibraryScripts)
  const [selectedScriptId, setSelectedScriptId] = useState<string>(initialLibraryScripts[0].id)
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>(initialGlobalSettings)

  const [runs, setRuns] = useState<TerminalRun[]>(initialRuns)
  const [activeRunId, setActiveRunId] = useState<string>(initialRuns[0].id)
  const [ptyOpen, setPtyOpen] = useState(false)

  const activeContext = contexts.find((ctx) => ctx.id === activeContextId) ?? contexts[0]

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

  const togglePinned = (contextId: string) => {
    setContexts((prev) =>
      prev.map((ctx) =>
        ctx.id === contextId
          ? { ...ctx, groupId: ctx.groupId === "pinned" ? "workspace" : "pinned" }
          : ctx,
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
      title: operation.name,
      contextId: activeContext.id,
      contextLabel: activeContext.label,
      branch: activeContext.branch,
      workingDir: activeContext.path,
      command,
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
          justifyContent: sidebarOpen ? "flex-start" : "center",
          pl: sidebarOpen && ctx.isWorktree ? 2 : sidebarOpen ? 1 : 0,
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: 0,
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
              <CallSplitIcon sx={{ fontSize: 17 }} />
            ) : (
              <FolderOutlinedIcon sx={{ fontSize: 17 }} />
            )}
          </Badge>
        </ListItemIcon>
        {sidebarOpen && (
          <ListItemText
            primary={
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 0.5,
                }}
              >
                <Typography variant="body2" noWrap sx={{ fontWeight: selected ? 600 : 500 }}>
                  {ctx.label}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ fontFamily: "monospace", fontSize: "0.68rem" }}
                >
                  {ctx.branch}
                </Typography>
              </Box>
            }
            secondary={ctx.path}
            slotProps={{
              secondary: {
                variant: "caption",
                noWrap: true,
                sx: { fontFamily: "monospace", fontSize: "0.68rem" },
              },
            }}
          />
        )}
      </ListItemButton>
    )

    return (
      <ListItem key={ctx.id} disablePadding sx={{ mb: 0.25 }}>
        {sidebarOpen ? (
          button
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

        {/* Search Repositories & Worktrees */}
        <Box sx={{ p: 1, borderBottom: 1, borderColor: "divider", flexShrink: 0 }}>
          {sidebarOpen ? (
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
            contextGroups.map((group) => {
              const items = filteredContexts.filter((ctx) => ctx.groupId === group.id)
              if (items.length === 0) return null
              const isExpanded = expandedGroups[group.id] ?? true

              return (
                <Box key={group.id} sx={{ mb: 1 }}>
                  <ListItemButton
                    onClick={() =>
                      setExpandedGroups((prev) => ({
                        ...prev,
                        [group.id]: !isExpanded,
                      }))
                    }
                    sx={{ py: 0.35, px: 1, minHeight: 28 }}
                  >
                    <Typography variant="overline" color="text.secondary" sx={{ flex: 1 }}>
                      {group.name} ({items.length})
                    </Typography>
                    {isExpanded ? (
                      <ExpandLessIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                    ) : (
                      <ExpandMoreIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                    )}
                  </ListItemButton>
                  <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                    <List dense disablePadding sx={{ mt: 0.25 }}>
                      {items.map(renderContextItem)}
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
            gap: 2,
          }}
        >
          {activeArea === "project" ? (
            <>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                {activeContext.isWorktree ? (
                  <CallSplitIcon fontSize="small" color="info" />
                ) : (
                  <FolderOutlinedIcon fontSize="small" color="primary" />
                )}
                <Typography variant="subtitle1" noWrap>
                  {activeContext.label}
                </Typography>
                <Chip
                  label={activeContext.branch}
                  variant="outlined"
                  color={activeContext.isWorktree ? "info" : "default"}
                  sx={{ fontFamily: "monospace" }}
                />
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ fontFamily: "monospace", display: { xs: "none", md: "block" } }}
                >
                  {activeContext.path}
                </Typography>
              </Box>

              <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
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
                ) : (
                  <SettingsOutlinedIcon fontSize="small" color="primary" />
                )}
                <Typography variant="subtitle1" noWrap>
                  {activeArea === "scripts" ? "Script Library" : "App Settings"}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ fontFamily: "monospace" }}
                >
                  {activeArea === "scripts"
                    ? globalSettings.scriptLibraryPath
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
          {activeArea === "project" && projectTab === "operations" && (
            <OperationsWorkspace
              context={activeContext}
              operations={initialOperations}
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
            />
          )}

          {activeArea === "project" && projectTab === "settings" && (
            <ProjectSettingsPanel
              context={activeContext}
              operations={initialOperations}
              onTogglePinned={togglePinned}
            />
          )}

          {activeArea === "scripts" && (
            <ScriptLibraryView
              scripts={scripts}
              operations={initialOperations}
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
    </Box>
  )
}

export default App
