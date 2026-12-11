import { useEffect, useMemo, useRef, useState } from "react"
import {
  Box,
  Button,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import ContentCopyIcon from "@mui/icons-material/ContentCopy"
import SearchIcon from "@mui/icons-material/Search"
import { type DockerContainer } from "./types"

type ContainerLogsViewProps = {
  container?: DockerContainer
  logOutput: Record<string, string[]>
  onClear: (containerId: string) => void
  onCopy: (logs: string[]) => void
}

export function ContainerLogsView({
  container,
  logOutput,
  onClear,
  onCopy,
}: ContainerLogsViewProps) {
  const [logQuery, setLogQuery] = useState("")
  const [logLineCount, setLogLineCount] = useState(50)
  const [followLogs, setFollowLogs] = useState(true)
  const [pauseScrolling, setPauseScrolling] = useState(false)
  const logEndRef = useRef<HTMLDivElement | null>(null)

  const visibleLogs = useMemo(() => {
    if (!container) return []
    const query = logQuery.trim().toLowerCase()
    return (logOutput[container.id] ?? [])
      .slice(-logLineCount)
      .filter((line) => !query || line.toLowerCase().includes(query))
  }, [container, logLineCount, logOutput, logQuery])

  useEffect(() => {
    if (followLogs && !pauseScrolling) {
      logEndRef.current?.scrollIntoView({ block: "end" })
    }
  }, [followLogs, pauseScrolling, visibleLogs])

  return (
    <Stack spacing={1.25} sx={{ height: "100%", minHeight: 300 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          flexWrap: "wrap",
          flexShrink: 0,
        }}
      >
        <TextField
          size="small"
          placeholder="Search logs..."
          value={logQuery}
          onChange={(event) => setLogQuery(event.target.value)}
          sx={{ width: { xs: "100%", sm: 260 } }}
          slotProps={{
            htmlInput: { "aria-label": "Search container logs" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <TextField
          select
          size="small"
          label="Recent lines"
          value={logLineCount}
          onChange={(event) => setLogLineCount(Number(event.target.value))}
          sx={{ width: 140 }}
        >
          {[25, 50, 100].map((count) => (
            <MenuItem key={count} value={count}>
              {count} lines
            </MenuItem>
          ))}
        </TextField>
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={followLogs}
              onChange={(event) => setFollowLogs(event.target.checked)}
            />
          }
          label={<Typography variant="caption">Follow</Typography>}
        />
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={pauseScrolling}
              onChange={(event) => setPauseScrolling(event.target.checked)}
            />
          }
          label={<Typography variant="caption">Pause scrolling</Typography>}
        />
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Copy displayed logs">
          <IconButton
            size="small"
            aria-label="Copy displayed logs"
            onClick={() => onCopy(visibleLogs)}
          >
            <ContentCopyIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Button
          size="small"
          disabled={!container}
          onClick={() => container && onClear(container.id)}
        >
          Clear output
        </Button>
      </Box>
      <Paper
        variant="outlined"
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          p: 1.5,
          bgcolor: "#090c10",
          color: "#cbd5e1",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
          fontSize: "0.78rem",
        }}
      >
        {visibleLogs.length > 0 ? (
          <Box component="pre" sx={{ m: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {visibleLogs.map((line, index) => (
              <Box
                key={`${index}-${line}`}
                component="span"
                sx={{
                  display: "block",
                  color: line.includes(" ERROR ")
                    ? "#fca5a5"
                    : line.includes(" WARN ")
                      ? "#fcd34d"
                      : "inherit",
                }}
              >
                {line}
              </Box>
            ))}
            <Box component="span" ref={logEndRef} sx={{ display: "block" }} />
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {logQuery ? "No log lines match this search." : "No output to display."}
          </Typography>
        )}
      </Paper>
      <Typography variant="caption" color="text.secondary">
        Showing {visibleLogs.length} lines · Mock log stream
      </Typography>
    </Stack>
  )
}
