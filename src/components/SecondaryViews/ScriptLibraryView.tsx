import { useState } from "react"
import {
  Box,
  Button,
  Chip,
  Divider,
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
import CodeIcon from "@mui/icons-material/Code"
import type { LibraryScript, ScriptRuntime } from "../../types"
import type { ScriptLibraryViewProps } from "./types"

export default function ScriptLibraryView({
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
  const referencingOperations = selectedScript
    ? operations.filter((operation) => operation.scriptId === selectedScript.id)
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
      args: [],
    }
    onAddScript(created)
    onSelectScript(created.id)
    setNewName("")
    setNewDesc("")
    setAdding(false)
  }

  return (
    <Box sx={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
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
            {(["all", "uv", "bash", "node"] as const).map((runtime) => (
              <Chip
                key={runtime}
                label={runtime === "all" ? "All" : runtime}
                variant={runtimeFilter === runtime ? "filled" : "outlined"}
                color={runtimeFilter === runtime ? "primary" : "default"}
                onClick={() => setRuntimeFilter(runtime)}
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
                  {selectedScript.dependencies.map((dependency) => (
                    <Chip key={dependency} label={dependency} variant="outlined" />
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
              {referencingOperations.length > 0 ? (
                <List dense disablePadding>
                  {referencingOperations.map((operation) => (
                    <ListItem key={operation.id} disableGutters divider>
                      <ListItemText primary={operation.name} secondary={operation.description} />
                      <Chip label={operation.mode} variant="outlined" />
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
