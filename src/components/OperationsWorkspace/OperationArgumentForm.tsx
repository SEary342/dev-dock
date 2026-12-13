import { useEffect, useState } from "react"
import {
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import AutorenewIcon from "@mui/icons-material/Autorenew"
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined"
import RestartAltIcon from "@mui/icons-material/RestartAlt"
import { resolveProviderChoices } from "../../api"
import type { OperationArg, OperationArgValue } from "../../types"
import type { OperationArgumentFormProps } from "./types"

function ArgumentControl({
  arg,
  value,
  contextPath,
  refreshingProvider,
  providerChoices,
  onSetValue,
  onRefreshProvider,
}: {
  arg: OperationArg
  value: OperationArgValue
  contextPath: string
  refreshingProvider: string | null
  providerChoices: string[]
  onSetValue: (key: string, value: OperationArgValue) => void
  onRefreshProvider: (providerName: string) => void
}) {
  if (arg.type === "boolean") {
    return (
      <Box sx={{ py: 0.25 }}>
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={Boolean(value)}
              onChange={(event) => onSetValue(arg.key, event.target.checked)}
            />
          }
          label={
            <Box>
              <Typography variant="body2">{arg.label}</Typography>
              {arg.description && (
                <Typography variant="caption" color="text.secondary">
                  {arg.description}
                </Typography>
              )}
            </Box>
          }
        />
      </Box>
    )
  }

  if (arg.type === "select") {
    return (
      <TextField
        select
        size="small"
        fullWidth
        label={arg.label}
        value={String(value)}
        onChange={(event) => onSetValue(arg.key, event.target.value)}
      >
        {(arg.options ?? []).map((option) => (
          <MenuItem key={option} value={option}>
            {option}
          </MenuItem>
        ))}
      </TextField>
    )
  }

  if (arg.type === "dynamic") {
    const isRefreshing = refreshingProvider === arg.providerName
    return (
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
        <TextField
          select
          size="small"
          fullWidth
          label={arg.label}
          helperText={arg.description}
          value={String(value)}
          onChange={(event) => onSetValue(arg.key, event.target.value)}
        >
          {providerChoices.map((choice) => (
            <MenuItem key={choice} value={choice} sx={{ fontFamily: "monospace", fontSize: 13 }}>
              {choice}
            </MenuItem>
          ))}
        </TextField>
        <Tooltip title={`Refresh ${arg.providerName ?? "provider"}`}>
          <IconButton
            size="small"
            aria-label={`Refresh ${arg.label}`}
            onClick={() => arg.providerName && onRefreshProvider(arg.providerName)}
            sx={{
              mt: 0.5,
              animation: isRefreshing ? "spin 0.6s linear infinite" : "none",
              "@keyframes spin": {
                from: { transform: "rotate(0deg)" },
                to: { transform: "rotate(360deg)" },
              },
            }}
          >
            <AutorenewIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    )
  }

  if (arg.type === "path") {
    return (
      <TextField
        size="small"
        fullWidth
        label={arg.label}
        value={String(value)}
        onChange={(event) => onSetValue(arg.key, event.target.value)}
        slotProps={{
          htmlInput: { style: { fontFamily: "monospace", fontSize: 13 } },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <Tooltip title="Browse path (desktop dialog)">
                  <IconButton
                    size="small"
                    edge="end"
                    aria-label={`Select path for ${arg.label}`}
                    onClick={() => onSetValue(arg.key, `${contextPath}/dist`)}
                  >
                    <FolderOpenOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </InputAdornment>
            ),
          },
        }}
      />
    )
  }

  return (
    <TextField
      size="small"
      fullWidth
      type={arg.type === "number" ? "number" : "text"}
      label={arg.label}
      placeholder={arg.placeholder}
      value={value}
      onChange={(event) =>
        onSetValue(arg.key, arg.type === "number" ? Number(event.target.value) : event.target.value)
      }
    />
  )
}

export default function OperationArgumentForm({
  operation,
  values,
  contextPath,
  contextId,
  activePresetId,
  onSetValue,
  onApplyPreset,
  onReset,
}: OperationArgumentFormProps) {
  const [refreshingProvider, setRefreshingProvider] = useState<string | null>(null)
  const [providerChoices, setProviderChoices] = useState<Record<string, string[]>>({})
  const [providerError, setProviderError] = useState<string | null>(null)

  useEffect(() => {
    const providerNames = [
      ...new Set(
        operation.args
          .filter((arg) => arg.type === "dynamic")
          .map((arg) => arg.providerName)
          .filter((providerName): providerName is string => Boolean(providerName)),
      ),
    ]

    for (const providerName of providerNames) {
      void resolveProviderChoices(providerName, contextId)
        .then((choices) =>
          setProviderChoices((previous) => ({ ...previous, [providerName]: choices })),
        )
        .catch((error) =>
          setProviderError(error instanceof Error ? error.message : String(error)),
        )
    }
  }, [contextId, operation.id, operation.args])

  const refreshDynamicChoices = async (providerName: string) => {
    setRefreshingProvider(providerName)
    setProviderError(null)
    try {
      const choices = await resolveProviderChoices(providerName, contextId)
      setProviderChoices((previous) => ({ ...previous, [providerName]: choices }))
    } catch (error) {
      setProviderError(error instanceof Error ? error.message : String(error))
    } finally {
      setRefreshingProvider(null)
    }
  }

  if (operation.args.length === 0 && operation.presets.length === 0) return null

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          mb: 1.5,
          flexWrap: "wrap",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
          <Typography variant="overline" color="text.secondary" sx={{ mr: 0.5 }}>
            Presets
          </Typography>
          {operation.presets.length > 0 ? (
            operation.presets.map((preset) => (
              <Chip
                key={preset.id}
                label={preset.name}
                color={
                  (activePresetId || operation.presets[0]?.id) === preset.id ? "primary" : "default"
                }
                variant={
                  (activePresetId || operation.presets[0]?.id) === preset.id ? "filled" : "outlined"
                }
                onClick={() => onApplyPreset(preset.id)}
              />
            ))
          ) : (
            <Typography variant="caption" color="text.secondary">
              None saved
            </Typography>
          )}
        </Box>
        <Button size="small" startIcon={<RestartAltIcon fontSize="small" />} onClick={onReset}>
          Reset
        </Button>
      </Box>

      {operation.args.length > 0 && (
        <>
          <Divider sx={{ mb: 2 }} />
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
              gap: 1.75,
              alignItems: "start",
            }}
          >
            {operation.args.map((arg) => (
              <ArgumentControl
                key={arg.key}
                arg={arg}
                value={values[arg.key] ?? arg.defaultValue}
                contextPath={contextPath}
                refreshingProvider={refreshingProvider}
                providerChoices={providerChoices[arg.providerName ?? ""] ?? []}
                onSetValue={onSetValue}
                onRefreshProvider={refreshDynamicChoices}
              />
            ))}
          </Box>
        </>
      )}
      {providerError && (
        <Typography variant="caption" color="error" sx={{ display: "block", mt: 1.5 }}>
          {providerError}
        </Typography>
      )}
    </Paper>
  )
}
