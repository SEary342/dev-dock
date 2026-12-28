import { useCallback, useEffect, useState } from "react"
import type { Dispatch, SetStateAction } from "react"
import { listRecentRuns, startRun, stopRun } from "../api"
import { clearRun, createAdHocRun, createOperationRun, removeRun } from "../appLogic"
import { clearTerminalOutput, discardTerminalOutput, emitTerminalOutput } from "../terminalOutput"
import type {
  Operation,
  OperationArgValue,
  ProcessEvent,
  TerminalRun,
  WorkingContext,
} from "../types"

type UseProcessRunsOptions = {
  activeContext: WorkingContext
  autoExpandPtyOnRun: boolean
  setPtyOpen: Dispatch<SetStateAction<boolean>>
  setTrustPromptContextId: Dispatch<SetStateAction<string>>
  reportBackendError: (action: string, error: unknown) => void
}

export function useProcessRuns({
  activeContext,
  autoExpandPtyOnRun,
  setPtyOpen,
  setTrustPromptContextId,
  reportBackendError,
}: UseProcessRunsOptions) {
  const [runs, setRuns] = useState<TerminalRun[]>([])
  const [terminalRuns, setTerminalRuns] = useState<TerminalRun[]>([])
  const [activeRunId, setActiveRunId] = useState("")

  useEffect(() => {
    let active = true
    void listRecentRuns()
      .then((recentRuns) => {
        if (!active) return
        setRuns(
          recentRuns.map<TerminalRun>((run) => ({
            id: run.runId,
            operationId: run.operationId,
            title: run.title,
            contextId: run.contextId,
            contextLabel: run.contextLabel,
            branch: run.branch,
            workingDir: run.workingDir,
            command: run.command,
            startedAt: run.startedAt,
            status: run.status.status === "running" ? "stopped" : run.status.status,
            duration: "persisted",
            clearCount: 0,
          })),
        )
      })
      .catch((error: unknown) => {
        if (active) reportBackendError("load recent runs", error)
      })

    return () => {
      active = false
    }
  }, [reportBackendError])

  const handleProcessEvent = useCallback((runId: string, event: ProcessEvent) => {
    if (event.kind === "output") {
      emitTerminalOutput(runId, event.data)
      return
    }
    if (event.kind === "completed") {
      const exitCode = Number.isInteger(event.exitCode) ? event.exitCode : null
      emitTerminalOutput(
        runId,
        exitCode === null
          ? "\r\nProcess exited without a numeric status"
          : `\r\nProcess exited with code ${exitCode}`,
      )
    } else if (event.kind === "stopped") {
      emitTerminalOutput(runId, "\r\nProcess stopped")
    } else if (event.kind === "warning") {
      emitTerminalOutput(runId, `\r\n! ${event.message}`)
      return
    } else if (event.kind === "error") {
      emitTerminalOutput(runId, `\r\n! ${event.message}`)
    }

    const updateStatus = (previous: TerminalRun[]): TerminalRun[] =>
      previous.map<TerminalRun>((run) => {
        if (run.id !== runId) return run
        switch (event.kind) {
          case "completed":
            return {
              ...run,
              status: event.exitCode === 0 ? "success" : "failed",
              duration: "complete",
            }
          case "stopped":
            return { ...run, status: "stopped" }
          case "error":
            return { ...run, status: "failed" }
          case "started":
            return run
        }
      })
    setRuns(updateStatus)
    setTerminalRuns(updateStatus)
  }, [])

  const handleRunOperation = useCallback(
    (operation: Operation, values: Record<string, OperationArgValue>, command: string) => {
      if (!activeContext.trusted) {
        setTrustPromptContextId(activeContext.id)
        return
      }

      const runId = `run-${Date.now()}`
      const startedAt = new Date().toISOString()
      const newRun = createOperationRun(operation, activeContext, command, runId, startedAt)

      setRuns((previous) => [newRun, ...previous])
      setTerminalRuns((previous) => [newRun, ...previous])
      setActiveRunId(runId)
      if (autoExpandPtyOnRun) setPtyOpen(true)

      void startRun(
        runId,
        activeContext.id,
        operation,
        values,
        operation.mode === "long-running",
        startedAt,
        activeContext.label,
        activeContext.branch,
        command,
        (event) => handleProcessEvent(runId, event),
      ).catch((error: unknown) => {
        reportBackendError("start operation", error)
        const markFailed = (previous: TerminalRun[]): TerminalRun[] =>
          previous.map<TerminalRun>((run) =>
            run.id === runId ? { ...run, status: "failed" } : run,
          )
        setRuns(markFailed)
        setTerminalRuns(markFailed)
        emitTerminalOutput(runId, `\r\n! ${String(error)}`)
      })
    },
    [
      activeContext,
      autoExpandPtyOnRun,
      handleProcessEvent,
      reportBackendError,
      setPtyOpen,
      setTrustPromptContextId,
    ],
  )

  const handleRunAdHoc = useCallback(
    (rawCommand: string) => {
      if (!activeContext.trusted) {
        setTrustPromptContextId(activeContext.id)
        return
      }

      const runId = `run-${Date.now()}`
      const startedAt = new Date().toISOString()
      const operation: Operation = {
        id: `adhoc-${runId}`,
        name: rawCommand.split(/\s+/)[0] || "Ad hoc",
        category: "Dev",
        description: "Ad hoc command",
        source: "ad-hoc",
        adHocKind: "command",
        adHocCommand: rawCommand,
        ownerRepo: activeContext.repoName,
        mode: "one-shot",
        args: [],
        presets: [],
      }
      const newRun = createAdHocRun(rawCommand, activeContext, runId, startedAt)

      setRuns((previous) => [newRun, ...previous])
      setTerminalRuns((previous) => [newRun, ...previous])
      setActiveRunId(runId)
      setPtyOpen(true)

      void startRun(
        runId,
        activeContext.id,
        operation,
        {},
        true,
        startedAt,
        activeContext.label,
        activeContext.branch,
        rawCommand,
        (event) => handleProcessEvent(runId, event),
      ).catch((error: unknown) => {
        reportBackendError("start ad hoc command", error)
        const markFailed = (previous: TerminalRun[]): TerminalRun[] =>
          previous.map<TerminalRun>((run) =>
            run.id === runId ? { ...run, status: "failed" } : run,
          )
        setRuns(markFailed)
        setTerminalRuns(markFailed)
        emitTerminalOutput(runId, `\r\n! ${String(error)}`)
      })
    },
    [activeContext, handleProcessEvent, reportBackendError, setPtyOpen, setTrustPromptContextId],
  )

  const handleStopRun = useCallback(
    (runId: string) => {
      void stopRun(runId).catch((error: unknown) => reportBackendError("stop process", error))
    },
    [reportBackendError],
  )

  const handleClearRun = useCallback((runId: string) => {
    clearTerminalOutput(runId)
    setTerminalRuns((previous) => clearRun(previous, runId))
  }, [])

  const handleCloseRun = useCallback(
    (runId: string) => {
      const run = terminalRuns.find((item) => item.id === runId)
      if (run?.status === "running") handleStopRun(runId)
      discardTerminalOutput(runId)
      setTerminalRuns((previous) => {
        const next = removeRun(previous, runId)
        if (activeRunId === runId) setActiveRunId(next[0]?.id ?? "")
        return next
      })
    },
    [activeRunId, handleStopRun, terminalRuns],
  )

  const handleCloseAllRuns = useCallback(() => {
    terminalRuns.forEach((run) => {
      if (run.status === "running") handleStopRun(run.id)
      discardTerminalOutput(run.id)
    })
    setTerminalRuns([])
    setActiveRunId("")
  }, [handleStopRun, terminalRuns])

  const upsertExternalRun = useCallback(
    (externalRun: TerminalRun, options?: { addToDrawer?: boolean }) => {
      const addToDrawer = options?.addToDrawer ?? true
      const mergeRun = (previous: TerminalRun[], onlyIfPresent: boolean): TerminalRun[] => {
        const index = previous.findIndex((item) => item.id === externalRun.id)
        if (index === -1) {
          return onlyIfPresent ? previous : [externalRun, ...previous]
        }
        const next = [...previous]
        next[index] = {
          ...next[index],
          ...externalRun,
          clearCount: next[index].clearCount,
        }
        return next
      }
      setRuns((previous) => mergeRun(previous, false))
      setTerminalRuns((previous) => mergeRun(previous, !addToDrawer))
    },
    [],
  )

  const openRunInDrawer = useCallback(
    (runId: string): boolean => {
      const alreadyOpen = terminalRuns.some((item) => item.id === runId)
      if (!alreadyOpen) {
        const existingRun = runs.find((item) => item.id === runId)
        if (existingRun) {
          setTerminalRuns((previous) =>
            previous.some((item) => item.id === runId) ? previous : [existingRun, ...previous],
          )
        }
      }
      setActiveRunId(runId)
      setPtyOpen(true)
      return !alreadyOpen
    },
    [runs, setPtyOpen, terminalRuns],
  )

  return {
    runs,
    terminalRuns,
    activeRunId,
    selectRun: setActiveRunId,
    handleRunOperation,
    handleRunAdHoc,
    handleStopRun,
    handleClearRun,
    handleCloseRun,
    handleCloseAllRuns,
    upsertExternalRun,
    openRunInDrawer,
  }
}
