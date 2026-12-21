import FolderOpenIcon from "@mui/icons-material/FolderOpen"
import { Button, Tooltip } from "@mui/material"
import { useMemo } from "react"
import { revealInFileManager } from "../../api"
import { OpenInDirButtonProps } from "./types"
import { getDesktopOS, getOpenInDirLabel } from "./utils"

export default function OpenInDirButton({
  targetPath,
  dense = false,
  createIfMissing = true,
  onError,
}: OpenInDirButtonProps & {
  createIfMissing?: boolean
  onError?: (message: string) => void
}) {
  const openDirLabel = useMemo(() => getOpenInDirLabel(getDesktopOS()), [])

  const handleReveal = async () => {
    try {
      await revealInFileManager(targetPath, createIfMissing)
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
