import AutorenewIcon from "@mui/icons-material/Autorenew"
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircle"
import ErrorOutlineIcon from "@mui/icons-material/Error"
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined"
import type { RunStatus } from "../../types"

type RunStatusIconProps = {
  status: RunStatus
}

export default function RunStatusIcon({ status }: RunStatusIconProps) {
  switch (status) {
    case "success":
      return <CheckCircleOutlineIcon fontSize="small" />
    case "failed":
      return <ErrorOutlineIcon fontSize="small" />
    case "running":
      return <AutorenewIcon fontSize="small" />
    case "stopped":
      return <StopCircleOutlinedIcon fontSize="small" />
  }
}
