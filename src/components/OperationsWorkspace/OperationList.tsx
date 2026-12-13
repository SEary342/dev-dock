import {
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import PlayArrowIcon from "@mui/icons-material/PlayArrow"
import SearchIcon from "@mui/icons-material/Search"
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined"
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined"
import WarningAmberIcon from "@mui/icons-material/WarningAmber"
import type { OperationListProps } from "./types"
import {
  formatRunTimestamp,
  getRunStatusLabel,
  getRunStatusTextColor,
  getSourceBadgeText,
} from "./utils"
import RunStatusIcon from "./RunStatusIcon"

export default function OperationList({
  operations,
  runs,
  contextId,
  selectedOperationId,
  query,
  showHidden,
  hiddenCount,
  lastRunByOperation,
  onQueryChange,
  onShowHiddenChange,
  onSelectOperation,
  onQuickRun,
  onOpenRegisterDialog,
  trusted,
}: OperationListProps) {
  return (
    <Box
      sx={{
        width: 272,
        flexShrink: 0,
        borderRight: 1,
        borderColor: "divider",
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
      }}
    >
      <Box sx={{ p: 1.25, borderBottom: 1, borderColor: "divider" }}>
        <Box sx={{ display: "flex", gap: 0.75, alignItems: "center" }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Filter operations..."
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            slotProps={{
              htmlInput: { "aria-label": "Filter operations" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" sx={{ color: "text.secondary" }} />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Tooltip title="Register script or operation">
            <Button
              size="small"
              variant="outlined"
              onClick={onOpenRegisterDialog}
              sx={{ minWidth: 0, px: 1, height: 32, flexShrink: 0 }}
              aria-label="Register script or operation"
            >
              <AddIcon fontSize="small" />
            </Button>
          </Tooltip>
        </Box>
        {hiddenCount > 0 && (
          <Box
            sx={{
              mt: 0.75,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Chip
              icon={
                showHidden ? (
                  <VisibilityOutlinedIcon sx={{ fontSize: "14px !important" }} />
                ) : (
                  <VisibilityOffOutlinedIcon sx={{ fontSize: "14px !important" }} />
                )
              }
              label={showHidden ? `Showing ${hiddenCount} hidden` : `${hiddenCount} hidden`}
              variant={showHidden ? "filled" : "outlined"}
              color={showHidden ? "info" : "default"}
              onClick={onShowHiddenChange}
              sx={{ cursor: "pointer" }}
            />
          </Box>
        )}
      </Box>

      <List dense sx={{ flex: 1, overflow: "auto", p: 0.75 }}>
        {operations.map((operation) => {
          const lastRun = lastRunByOperation.get(operation.id)
          const operationRunning = runs.some(
            (run) =>
              run.contextId === contextId &&
              run.operationId === operation.id &&
              run.status === "running",
          )
          return (
            <ListItem
              key={operation.id}
              disablePadding
              sx={{ mb: 0.25, opacity: operation.hidden ? 0.55 : 1 }}
              secondaryAction={
                <Tooltip
                  title={
                    !trusted
                      ? "Trust this repository before running operations"
                      : operationRunning
                        ? "Running"
                        : `Quick run ${operation.name}`
                  }
                >
                  <IconButton
                    size="small"
                    edge="end"
                    color={operationRunning ? "info" : "default"}
                    aria-label={`Run ${operation.name}`}
                    disabled={!trusted}
                    onClick={(event) => {
                      event.stopPropagation()
                      onSelectOperation(operation.id)
                      onQuickRun(operation)
                    }}
                  >
                    <PlayArrowIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              }
            >
              <ListItemButton
                selected={selectedOperationId === operation.id}
                onClick={() => onSelectOperation(operation.id)}
                sx={{ py: 0.75, px: 1.25, pr: 4.5 }}
              >
                <ListItemText
                  primary={
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                        {operation.name}
                      </Typography>
                      {operation.destructive && (
                        <WarningAmberIcon sx={{ fontSize: 14, color: "warning.main" }} />
                      )}
                      {lastRun && (
                        <Tooltip
                          title={`Last run: ${getRunStatusLabel(lastRun.status)} at ${formatRunTimestamp(lastRun.startedAt)}`}
                        >
                          <Box
                            component="span"
                            aria-label={`Last run: ${getRunStatusLabel(lastRun.status)}`}
                            sx={{
                              display: "inline-flex",
                              color: getRunStatusTextColor(lastRun.status),
                            }}
                          >
                            <RunStatusIcon status={lastRun.status} />
                          </Box>
                        </Tooltip>
                      )}
                    </Box>
                  }
                  secondary={`${getSourceBadgeText(operation)}${operation.hidden ? " • hidden" : ""}${
                    lastRun
                      ? ` • Last run: ${getRunStatusLabel(lastRun.status)} · ${formatRunTimestamp(lastRun.startedAt, true)}`
                      : ""
                  }`}
                  slotProps={{
                    secondary: { variant: "caption", noWrap: true },
                  }}
                />
              </ListItemButton>
            </ListItem>
          )
        })}
      </List>
    </Box>
  )
}
