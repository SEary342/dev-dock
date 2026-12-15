import {
  Box,
  Button,
  Chip,
  Divider,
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
import CloseIcon from "@mui/icons-material/Close"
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
  categoryOptions,
  selectedCategory,
  onSelectCategory,
  sourceOptions,
  selectedSource,
  onSelectSource,
  onQueryChange,
  onShowHiddenChange,
  onSelectOperation,
  onQuickRun,
  onOpenRegisterDialog,
  trusted,
}: OperationListProps) {
  const hasActiveFilters = Boolean(query.trim() || selectedCategory || selectedSource)
  const hasFacetSelection = Boolean(selectedCategory || selectedSource)
  const hasChipRows = sourceOptions.length > 0 || categoryOptions.length > 0
  const showDivider = sourceOptions.length > 0 && categoryOptions.length > 0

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
              sx={{ minWidth: 0, px: 1, height: 36, flexShrink: 0 }}
              aria-label="Register script or operation"
            >
              <AddIcon fontSize="small" />
            </Button>
          </Tooltip>
        </Box>

        {hasChipRows && (
          <Box
            sx={{
              mt: 0.75,
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 0.5,
            }}
          >
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 0.5,
              }}
            >
              {sourceOptions.map((source) => {
                const active = selectedSource === source
                return (
                  <Chip
                    key={`source-${source}`}
                    size="small"
                    label={source}
                    clickable
                    variant={active ? "filled" : "outlined"}
                    color={active ? "primary" : "default"}
                    onClick={() => onSelectSource(active ? null : source)}
                  />
                )
              })}

              {showDivider && (
                <Divider
                  orientation="vertical"
                  sx={{ height: 16, alignSelf: "center", mx: 0.25 }}
                />
              )}

              {categoryOptions.map((category) => {
                const active = selectedCategory === category
                return (
                  <Chip
                    key={`cat-${category}`}
                    size="small"
                    label={category}
                    clickable
                    variant={active ? "filled" : "outlined"}
                    color={active ? "secondary" : "default"}
                    onClick={() => onSelectCategory(active ? null : category)}
                  />
                )
              })}
            </Box>

            {hasFacetSelection && (
              <Box sx={{ flexShrink: 0 }}>
                <Tooltip title="Clear category and source filters">
                  <IconButton
                    size="small"
                    aria-label="Clear category and source filters"
                    onClick={() => {
                      onSelectCategory(null)
                      onSelectSource(null)
                    }}
                  >
                    <CloseIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            )}
          </Box>
        )}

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
              size="small"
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
        {operations.length === 0 ? (
          <Box sx={{ px: 1.25, py: 2, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              {hasActiveFilters ? "No matching operations." : "No operations available."}
            </Typography>
          </Box>
        ) : (
          operations.map((operation) => {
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
                  sx={{
                    py: 0.75,
                    px: 1.25,
                    pr: 4.5,
                    borderRadius: 1,
                    borderLeft: 3,
                    borderColor: "transparent",
                    "&.Mui-selected": {
                      bgcolor: "action.selected",
                      borderColor: "primary.main",
                    },
                    "&.Mui-selected:hover": {
                      bgcolor: "action.selected",
                    },
                  }}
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
          })
        )}
      </List>
    </Box>
  )
}
