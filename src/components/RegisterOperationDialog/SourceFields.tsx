import { Alert, Box, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material"
import type { AdHocKind, ScriptRuntime } from "../../types"
import type { RegistrableSource, SourceFieldsProps } from "./types"
import { defaultCodeByKind } from "./utils"

export default function SourceFields({
  source,
  scripts,
  scriptLibraryPath,
  scriptId,
  projectScriptPath,
  projectRuntime,
  adHocKind,
  adHocCommand,
  onSourceChange,
  onScriptIdChange,
  onProjectScriptPathChange,
  onProjectRuntimeChange,
  onAdHocKindChange,
  onAdHocCommandChange,
}: SourceFieldsProps) {
  return (
    <>
      <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tabs
          value={source}
          onChange={(_, value: RegistrableSource) => onSourceChange(value)}
          variant="fullWidth"
        >
          <Tab value="script-library" label="Script Library" />
          <Tab value="local-project" label="Local Project Script" />
          <Tab value="ad-hoc" label="Ad Hoc Command / Script" />
        </Tabs>
      </Box>

      {source === "script-library" && (
        <TextField
          select
          size="small"
          fullWidth
          label="Script from Library"
          helperText={`Stored under ${scriptLibraryPath}`}
          value={scriptId}
          onChange={(event) => onScriptIdChange(event.target.value)}
        >
          {scripts.map((script) => (
            <MenuItem key={script.id} value={script.id}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                  {script.relativePath}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  ({script.runtime})
                </Typography>
              </Box>
            </MenuItem>
          ))}
        </TextField>
      )}

      {source === "local-project" && (
        <Stack spacing={1.5}>
          <Alert severity="info" variant="outlined" sx={{ py: 0.5 }}>
            Local project scripts live inside the repository and are treated as executable code.
            Registration metadata is saved only in user-level DevDock config.
          </Alert>
          <Box sx={{ display: "flex", gap: 1.5 }}>
            <TextField
              size="small"
              fullWidth
              label="Path in Repository"
              placeholder="./scripts/bootstrap.sh"
              value={projectScriptPath}
              onChange={(event) => onProjectScriptPathChange(event.target.value)}
              slotProps={{
                htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
              }}
            />
            <TextField
              select
              size="small"
              label="Runtime"
              value={projectRuntime}
              onChange={(event) =>
                onProjectRuntimeChange(event.target.value as ScriptRuntime | "executable")
              }
              sx={{ width: 150, flexShrink: 0 }}
            >
              <MenuItem value="bash">Shell (.sh)</MenuItem>
              <MenuItem value="uv">Python (uv)</MenuItem>
              <MenuItem value="node">Node</MenuItem>
              <MenuItem value="executable">Executable</MenuItem>
            </TextField>
          </Box>
        </Stack>
      )}

      {source === "ad-hoc" && (
        <Stack spacing={1.5}>
          <TextField
            select
            size="small"
            label="Ad Hoc Kind"
            value={adHocKind}
            onChange={(event) => {
              const next = event.target.value as AdHocKind
              onAdHocKindChange(next)
              if (Object.values(defaultCodeByKind).includes(adHocCommand)) {
                onAdHocCommandChange(defaultCodeByKind[next])
              }
            }}
          >
            <MenuItem value="command">Command (e.g. npm run test, cargo check)</MenuItem>
            <MenuItem value="python">Python Script (uv run)</MenuItem>
            <MenuItem value="shell">Shell Script (bash)</MenuItem>
          </TextField>
          {adHocKind === "command" ? (
            <TextField
              size="small"
              fullWidth
              label="Command"
              placeholder="npm run test"
              helperText="Executed inside the selected project or worktree working directory."
              value={adHocCommand}
              onChange={(event) => onAdHocCommandChange(event.target.value)}
              slotProps={{
                htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
              }}
            />
          ) : (
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={4}
              label={adHocKind === "python" ? "Python Script (.py)" : "Shell Script (.sh)"}
              value={adHocCommand}
              onChange={(event) => onAdHocCommandChange(event.target.value)}
              slotProps={{
                htmlInput: {
                  style: { fontFamily: "monospace", fontSize: 12, lineHeight: 1.5 },
                },
              }}
            />
          )}
        </Stack>
      )}
    </>
  )
}
