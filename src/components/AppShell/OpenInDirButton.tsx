import FolderOpenIcon from "@mui/icons-material/FolderOpen"
import { Button, Tooltip } from "@mui/material"
import { invoke } from "@tauri-apps/api/core"
import { useMemo } from "react"
import { OpenInDirButtonProps } from "./types"
import { getDesktopOS } from "./utils"

export function getLabel(os: ReturnType<typeof getDesktopOS>): string {
  switch (os) {
    case "macOS":
      return "Reveal in Finder"
    case "Windows":
      return "Open Folder"
    case "Linux":
    case "Unknown":
    default:
      return "Open Directory"
  }
}

export default function OpenInDirButton({
  targetPath,
  dense = false,
  createIfMissing = true,
  onError,
}: OpenInDirButtonProps & {
  createIfMissing?: boolean
  onError?: (message: string) => void
}) {
  const openDirLabel = useMemo(() => getLabel(getDesktopOS()), [])

  const handleReveal = async () => {
    try {
      await invoke("reveal_in_file_manager", {
        path: targetPath,
        createIfMissing,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      onError?.(message)
    }
  }

  return (
    <Tooltip title={openDirLabel}>
      <Button
        variant="outlined"
        size="small"
        aria-label={openDirLabel}
        onClick={handleReveal}
        startIcon={dense ? undefined : <FolderOpenIcon fontSize="small" />}
        sx={
          dense
            ? {
                minWidth: 0,
                px: 0.75,
                py: 0.5,
              }
            : undefined
        }
      >
        {dense ? <FolderOpenIcon fontSize="small" /> : openDirLabel}
      </Button>
    </Tooltip>
  )
}
