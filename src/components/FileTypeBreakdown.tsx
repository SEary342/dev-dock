import { Box, Typography } from "@mui/material"

const fileTypeColors: Record<string, string> = {
  Rust: "#dea584",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572a5",
  Go: "#00add8",
  HTML: "#e34c26",
  CSS: "#563d7c",
  JSON: "#8b949e",
  TOML: "#9c4121",
  Lockfile: "#f0b72f",
  YAML: "#cb171e",
  Markdown: "#083fa1",
  Text: "#8b949e",
  "Git Ignore": "#f05032",
  "Python Configuration": "#3572a5",
  Shell: "#89e051",
  SQL: "#e38c00",
  Java: "#b07219",
  Kotlin: "#a97bff",
  Groovy: "#4298b8",
  Swift: "#f05138",
  C: "#555555",
  "C++": "#f34b7d",
  "C#": "#178600",
  Ruby: "#701516",
  PHP: "#4f5d95",
  Docker: "#384d54",
  Make: "#427819",
  Just: "#ffcc33",
  XML: "#0060ac",
  Other: "#6e7681",
}

const fileTypeColor = (fileType: string) =>
  fileTypeColors[fileType] ?? fileTypeColors.Other

type FileTypeBreakdownProps = {
  fileTypes: Record<string, number>
}

export default function FileTypeBreakdown({ fileTypes }: FileTypeBreakdownProps) {
  const sortedFileTypes = Object.entries(fileTypes).sort(([, left], [, right]) => right - left)

  if (sortedFileTypes.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No files were found for this repository.
      </Typography>
    )
  }

  return (
    <>
      <Box
        aria-label="File type percentage bar"
        sx={{
          display: "flex",
          width: "100%",
          height: 10,
          overflow: "hidden",
          borderRadius: 1,
          bgcolor: "action.hover",
        }}
      >
        {sortedFileTypes.map(([fileType, percentage]) => (
          <Box
            key={fileType}
            title={`${fileType}: ${percentage.toFixed(1)}%`}
            sx={{
              width: `${percentage}%`,
              bgcolor: fileTypeColor(fileType),
            }}
          />
        ))}
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            sm: "repeat(3, minmax(0, 1fr))",
          },
          gap: 0.75,
          mt: 1.5,
        }}
      >
        {sortedFileTypes.map(([fileType, percentage]) => (
          <Box
            key={fileType}
            sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}
          >
            <Box
              sx={{
                width: 8,
                height: 8,
                flexShrink: 0,
                borderRadius: "50%",
                bgcolor: fileTypeColor(fileType),
              }}
            />
            <Typography variant="caption" noWrap sx={{ flex: 1, color: "text.secondary" }}>
              {fileType}
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: "monospace" }}>
              {percentage.toFixed(1)}%
            </Typography>
          </Box>
        ))}
      </Box>
    </>
  )
}
