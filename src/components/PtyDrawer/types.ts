import type { TerminalRun, WorkingContext } from "../../types"

export type PtyDrawerProps = {
  open: boolean
  onToggleOpen: () => void
  runs: TerminalRun[]
  activeRunId: string
  onSelectRun: (runId: string) => void
  onStopRun: (runId: string) => void
  onClearRun: (runId: string) => void
  onCloseRun: (runId: string) => void
  onCloseAllRuns: () => void
  activeContext: WorkingContext
  onRunAdHoc: (command: string) => void
}
