import { useState } from "react"
import {
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import CodeIcon from "@mui/icons-material/Code"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined"
import devdockLogo from "../assets/devdock-logo.png"
import {
  discoveryOriginLabels,
  operationSourceLabels,
  type ContextGroup,
  type GlobalSettings,
  type LibraryScript,
  type Operation,
  type ScriptRuntime,
  type WorkingContext,
} from "../workbenchData"

type ProjectSettingsPanelProps = {
  context: WorkingContext
  groups: ContextGroup[]
  operations: Operation[]
  onChangeGroup: (contextId: string, groupId: string) => void
  onOpenRegisterDialog: () => void
  onRemoveOperation: (operationId: string) => void
}

export function ProjectSettingsPanel({
  context,
  groups,
  operations,
  onChangeGroup,
  onOpenRegisterDialog,
  onRemoveOperation,
}: ProjectSettingsPanelProps) {
  const [envOverride, setEnvOverride] = useState("RUST_LOG=info")
  const repoOps = operations.filter((op) => !op.ownerRepo || op.ownerRepo === context.repoName)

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
              value={context.groupId}
              onChange={(event) => onChangeGroup(context.id, event.target.value)}
              sx={{ minWidth: 160 }}
            >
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
          </Box>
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
            {repoOps.map((op) => (
              <ListItem
                key={op.id}
                divider
                disableGutters
                secondaryAction={
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                    <Chip
                      label={
                        op.source === "discovered" && op.discoveredFrom
                          ? `Auto: ${discoveryOriginLabels[op.discoveredFrom]}`
                          : op.ownerRepo
                            ? `${operationSourceLabels[op.source]} (${op.ownerRepo})`
                            : `${operationSourceLabels[op.source]} (Shared)`
                      }
                      variant="outlined"
                    />
                    {op.ownerRepo && op.source !== "discovered" && (
                      <IconButton
                        size="small"
                        aria-label={`Unregister ${op.name}`}
                        onClick={() => onRemoveOperation(op.id)}
                      >
                        <DeleteOutlinedIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                }
              >
                <ListItemText
                  primary={op.name}
                  secondary={`${op.presets.length} preset${op.presets.length === 1 ? "" : "s"} • ${op.mode}`}
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      </Stack>
    </Box>
  )
}

type ScriptLibraryViewProps = {
  scripts: LibraryScript[]
  operations: Operation[]
  selectedScriptId: string
  scriptLibraryPath: string
  onSelectScript: (scriptId: string) => void
  onAddScript: (script: LibraryScript) => void
  onOpenGlobalSettings: () => void
}

export function ScriptLibraryView({
  scripts,
  operations,
  selectedScriptId,
  scriptLibraryPath,
  onSelectScript,
  onAddScript,
  onOpenGlobalSettings,
}: ScriptLibraryViewProps) {
  const [runtimeFilter, setRuntimeFilter] = useState<"all" | ScriptRuntime>("all")
  const [adding, setAdding] = useState(false)
  const [newName, setNewName] = useState("")
  const [newRuntime, setNewRuntime] = useState<ScriptRuntime>("uv")
  const [newDesc, setNewDesc] = useState("")

  const filteredScripts = scripts.filter(
    (script) => runtimeFilter === "all" || script.runtime === runtimeFilter,
  )
  const selectedScript =
    filteredScripts.find((script) => script.id === selectedScriptId) ?? filteredScripts[0] ?? null
  const referencingOps = selectedScript
    ? operations.filter((op) => op.scriptId === selectedScript.id)
    : []

  const handleCreateScript = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmedName = newName.trim()
    if (!trimmedName) return
    const created: LibraryScript = {
      id: `script-${Date.now()}`,
      name: trimmedName,
      relativePath: `custom/${trimmedName}`,
      runtime: newRuntime,
      description: newDesc.trim() || "Custom Script Library entry.",
      dependencies: [],
    }
    onAddScript(created)
    onSelectScript(created.id)
    setNewName("")
    setNewDesc("")
    setAdding(false)
  }

  return (
    <Box sx={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
      {/* Left script list */}
      <Box
        sx={{
          width: 280,
          flexShrink: 0,
          borderRight: 1,
          borderColor: "divider",
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}
      >
        <Box sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
          <Box
            sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}
          >
            <Typography variant="overline" color="text.secondary">
              Centralized Scripts
            </Typography>
            <Button
              size="small"
              startIcon={<AddIcon fontSize="small" />}
              onClick={() => setAdding((prev) => !prev)}
            >
              New
            </Button>
          </Box>
          <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: "wrap" }}>
            {(["all", "uv", "bash", "node"] as const).map((rt) => (
              <Chip
                key={rt}
                label={rt === "all" ? "All" : rt}
                variant={runtimeFilter === rt ? "filled" : "outlined"}
                color={runtimeFilter === rt ? "primary" : "default"}
                onClick={() => setRuntimeFilter(rt)}
              />
            ))}
          </Stack>
        </Box>

        <List dense sx={{ flex: 1, overflow: "auto", p: 1 }}>
          {filteredScripts.map((script) => (
            <ListItem key={script.id} disablePadding sx={{ mb: 0.25 }}>
              <Box
                onClick={() => onSelectScript(script.id)}
                sx={{
                  width: "100%",
                  px: 1.25,
                  py: 0.75,
                  borderRadius: 1,
                  cursor: "pointer",
                  bgcolor: selectedScript?.id === script.id ? "action.selected" : "transparent",
                  "&:hover": { bgcolor: "action.hover" },
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{ fontWeight: 500, fontFamily: "monospace" }}
                  >
                    {script.name}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    noWrap
                    sx={{ display: "block" }}
                  >
                    {script.relativePath}
                  </Typography>
                </Box>
                <Chip label={script.runtime} variant="outlined" />
              </Box>
            </ListItem>
          ))}
        </List>
      </Box>

      {/* Script inspector */}
      <Box sx={{ flex: 1, overflow: "auto", p: 2, minHeight: 0 }}>
        {adding && (
          <Paper
            component="form"
            onSubmit={handleCreateScript}
            variant="outlined"
            sx={{ p: 2, mb: 2, maxWidth: 680 }}
          >
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
              Register Script in Library
            </Typography>
            <Stack spacing={1.5}>
              <Box sx={{ display: "flex", gap: 1.5 }}>
                <TextField
                  size="small"
                  label="Script filename"
                  placeholder="deploy_preview.py"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  sx={{ flex: 1 }}
                />
                <TextField
                  select
                  size="small"
                  label="Runtime"
                  value={newRuntime}
                  onChange={(event) => setNewRuntime(event.target.value as ScriptRuntime)}
                  sx={{ width: 130 }}
                >
                  <MenuItem value="uv">uv (Python)</MenuItem>
                  <MenuItem value="bash">bash</MenuItem>
                  <MenuItem value="node">node</MenuItem>
                </TextField>
              </Box>
              <TextField
                size="small"
                label="Description"
                value={newDesc}
                onChange={(event) => setNewDesc(event.target.value)}
              />
              <Box sx={{ display: "flex", gap: 1, justifyContent: "flex-end" }}>
                <Button onClick={() => setAdding(false)}>Cancel</Button>
                <Button type="submit" variant="contained" disabled={!newName.trim()}>
                  Add Script
                </Button>
              </Box>
            </Stack>
          </Paper>
        )}

        {selectedScript ? (
          <Stack spacing={2} sx={{ maxWidth: 680 }}>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  mb: 1,
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <CodeIcon fontSize="small" color="info" />
                  <Typography variant="subtitle1" sx={{ fontFamily: "monospace" }}>
                    {selectedScript.name}
                  </Typography>
                  <Chip label={selectedScript.runtime} color="info" variant="outlined" />
                </Box>
                <Button size="small" onClick={onOpenGlobalSettings}>
                  Library Root Settings
                </Button>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                {selectedScript.description}
              </Typography>
              <Divider sx={{ mb: 1.5 }} />
              <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                Resolved Location
              </Typography>
              <Typography variant="body2" sx={{ fontFamily: "monospace", mb: 1.5 }}>
                {scriptLibraryPath}/{selectedScript.relativePath}
              </Typography>

              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mb: 0.5 }}
              >
                Explicit Dependencies
              </Typography>
              {selectedScript.dependencies.length > 0 ? (
                <Stack direction="row" spacing={0.75}>
                  {selectedScript.dependencies.map((dep) => (
                    <Chip key={dep} label={dep} variant="outlined" />
                  ))}
                </Stack>
              ) : (
                <Typography variant="caption" color="text.secondary">
                  None (uses standard system runtime).
                </Typography>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Operations Using This Script
              </Typography>
              {referencingOps.length > 0 ? (
                <List dense disablePadding>
                  {referencingOps.map((op) => (
                    <ListItem key={op.id} disableGutters divider>
                      <ListItemText primary={op.name} secondary={op.description} />
                      <Chip label={op.mode} variant="outlined" />
                    </ListItem>
                  ))}
                </List>
              ) : (
                <Typography variant="caption" color="text.secondary">
                  Not bound to an operation yet.
                </Typography>
              )}
            </Paper>
          </Stack>
        ) : (
          <Typography variant="body2" color="text.secondary">
            No scripts match the active filter.
          </Typography>
        )}
      </Box>
    </Box>
  )
}

type AppSettingsViewProps = {
  settings: GlobalSettings
  onUpdateSettings: (next: GlobalSettings) => void
}

export function AppSettingsView({ settings, onUpdateSettings }: AppSettingsViewProps) {
  const [newFolder, setNewFolder] = useState("")

  const addDiscoveryFolder = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = newFolder.trim()
    if (!trimmed || settings.discoveryFolders.includes(trimmed)) return
    onUpdateSettings({
      ...settings,
      discoveryFolders: [...settings.discoveryFolders, trimmed],
    })
    setNewFolder("")
  }

  const removeDiscoveryFolder = (folder: string) => {
    onUpdateSettings({
      ...settings,
      discoveryFolders: settings.discoveryFolders.filter((item) => item !== folder),
    })
  }

  return (
    <Box sx={{ p: 2, overflow: "auto", flex: 1, minHeight: 0 }}>
      <Stack spacing={2} sx={{ maxWidth: 760 }}>
        {/* Branding Header */}
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            display: "flex",
            alignItems: "center",
            gap: 2.5,
          }}
        >
          <Box
            component="img"
            src={devdockLogo}
            alt="DevDock Logo"
            sx={{
              width: 84,
              height: 84,
              borderRadius: 2,
              objectFit: "cover",
              bgcolor: "#f8fafc",
              p: 0.5,
              flexShrink: 0,
            }}
          />
          <Box>
            <Typography variant="h6">DevDock Workbench</Typography>
            <Typography variant="body2" color="text.secondary">
              Local-first desktop workbench for Git repositories and worktrees, with reusable
              scripts from the Script Library and managed PTY execution.
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
              Config schema v1 • Local user-level JSON configuration
            </Typography>
          </Box>
        </Paper>

        {/* Global Script Library Settings */}
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="subtitle1" gutterBottom>
            Script Library
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
            Script directory and runtime executable shared across all projects.
          </Typography>
          <Stack spacing={1.5}>
            <TextField
              size="small"
              label="Script Library Directory"
              value={settings.scriptLibraryPath}
              onChange={(event) =>
                onUpdateSettings({ ...settings, scriptLibraryPath: event.target.value })
              }
              slotProps={{
                htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
              }}
            />
            <TextField
              size="small"
              label="uv Executable"
              value={settings.uvBinary}
              onChange={(event) => onUpdateSettings({ ...settings, uvBinary: event.target.value })}
              slotProps={{
                htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
              }}
            />
          </Stack>
        </Paper>

        {/* Project Discovery Folders */}
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="subtitle1" gutterBottom>
            Project Discovery Folders
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
            DevDock scans these folders read-only for Git repositories and worktrees.
          </Typography>
          <List dense disablePadding sx={{ mb: 1.5 }}>
            {settings.discoveryFolders.map((folder) => (
              <ListItem
                key={folder}
                divider
                secondaryAction={
                  <IconButton
                    size="small"
                    aria-label={`Remove ${folder}`}
                    onClick={() => removeDiscoveryFolder(folder)}
                  >
                    <DeleteOutlinedIcon fontSize="small" />
                  </IconButton>
                }
              >
                <FolderOutlinedIcon fontSize="small" sx={{ mr: 1.25, color: "text.secondary" }} />
                <ListItemText
                  primary={folder}
                  slotProps={{
                    primary: { sx: { fontFamily: "monospace", fontSize: 13 } },
                  }}
                />
              </ListItem>
            ))}
          </List>
          <Box component="form" onSubmit={addDiscoveryFolder} sx={{ display: "flex", gap: 1 }}>
            <TextField
              size="small"
              fullWidth
              placeholder="~/Projects"
              value={newFolder}
              onChange={(event) => setNewFolder(event.target.value)}
              slotProps={{
                htmlInput: {
                  "aria-label": "Add project discovery folder",
                  style: { fontFamily: "monospace", fontSize: 13 },
                },
              }}
            />
            <Button
              type="submit"
              variant="outlined"
              startIcon={<AddIcon fontSize="small" />}
              disabled={!newFolder.trim()}
            >
              Add
            </Button>
          </Box>
        </Paper>

        {/* Execution & PTY Preferences */}
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="subtitle1" gutterBottom>
            Execution & PTY Behavior
          </Typography>
          <Stack spacing={1}>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={settings.confirmModifyingOps}
                  onChange={(event) =>
                    onUpdateSettings({
                      ...settings,
                      confirmModifyingOps: event.target.checked,
                    })
                  }
                />
              }
              label={
                <Typography variant="body2">
                  Confirm before running potentially destructive or modifying operations
                </Typography>
              }
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={settings.autoExpandPtyOnRun}
                  onChange={(event) =>
                    onUpdateSettings({
                      ...settings,
                      autoExpandPtyOnRun: event.target.checked,
                    })
                  }
                />
              }
              label={
                <Typography variant="body2">
                  Automatically expand PTY drawer when an operation starts
                </Typography>
              }
            />
            <TextField
              size="small"
              type="number"
              label="PTY Scrollback Lines"
              value={settings.scrollbackLines}
              onChange={(event) =>
                onUpdateSettings({
                  ...settings,
                  scrollbackLines: Number(event.target.value) || 1000,
                })
              }
              sx={{ maxWidth: 200, mt: 0.5 }}
            />
          </Stack>
        </Paper>
      </Stack>
    </Box>
  )
}
