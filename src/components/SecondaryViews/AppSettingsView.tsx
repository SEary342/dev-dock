import { useEffect, useState } from "react"
import {
  Box,
  Button,
  Chip,
  FormControlLabel,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined"
import { open } from "@tauri-apps/plugin-dialog"
import { getAppVersion } from "../../api"
import devdockLogo from "../../assets/devdock-logo.svg"
import type { AppSettingsViewProps } from "./types"

export default function AppSettingsView({
  settings,
  onUpdateSettings,
  onPickerError,
}: AppSettingsViewProps) {
  const [newFolder, setNewFolder] = useState("")
  const [appVersion, setAppVersion] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void getAppVersion()
      .then((version) => {
        if (active) setAppVersion(version)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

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

  const browseDiscoveryFolder = async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Choose a project discovery folder",
      })
      if (typeof selected !== "string" || settings.discoveryFolders.includes(selected)) return

      onUpdateSettings({
        ...settings,
        discoveryFolders: [...settings.discoveryFolders, selected],
      })
    } catch (error) {
      onPickerError(error)
    }
  }

  return (
    <Box sx={{ p: 2, overflow: "auto", flex: 1, minHeight: 0 }}>
      <Stack spacing={2} sx={{ maxWidth: 760 }}>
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
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography variant="h6">DevDock Workbench</Typography>
              {appVersion && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`v${appVersion}`}
                  sx={{ fontFamily: "monospace", height: 22 }}
                />
              )}
            </Box>
            <Typography variant="body2" color="text.secondary">
              Local-first desktop workbench for Git repositories and worktrees, with reusable
              scripts from the Script Library and managed PTY execution.
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: "monospace" }}>
              Config schema v1 • Local user-level JSON configuration
            </Typography>
          </Box>
        </Paper>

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
            <Button
              type="button"
              variant="outlined"
              startIcon={<FolderOutlinedIcon fontSize="small" />}
              onClick={() => void browseDiscoveryFolder()}
            >
              Browse
            </Button>
          </Box>
        </Paper>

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
