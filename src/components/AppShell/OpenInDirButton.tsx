import FolderOpenIcon from "@mui/icons-material/FolderOpen"
import { Button } from "@mui/material"
import { useMemo } from "react"
import { OpenInDirButtonProps } from "./types"

import { DesktopOS, getDesktopOS } from "./utils"

export function getLabel(os: DesktopOS = getDesktopOS()): string {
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

export default function OpenInDirButton({ onClick }: OpenInDirButtonProps) {
  const openDirLabel = useMemo(() => getLabel(), [])
  return (
    <Button
      variant="outlined"
      size="small"
      onClick={onClick}
      startIcon={<FolderOpenIcon fontSize="small" />}
    >
      {openDirLabel}
    </Button>
  )
}
