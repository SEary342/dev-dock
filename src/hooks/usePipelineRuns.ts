import { useCallback, useEffect, useRef, useState } from "react"
import {
  cancelPipelineRun,
  listPipelineRuns,
  loadPipeline,
  savePipeline,
  startPipelineRun,
} from "../api"
import { getCanonicalRepositoryId } from "../appLogic"
import { emitTerminalOutput } from "../terminalOutput"
import type {
  Operation,
  PipelineJobStatus,
  PipelineRun,
  PipelineStage,
  ProjectPipeline,
  RunStatus,
  TerminalRun,
  WorkingContext,
} from "../types"

type UsePipelineRunsOptions = {
  activeContext: WorkingContext
  operations: Operation[]
  upsertExternalRun: (run: TerminalRun, options?: { addToDrawer?: boolean }) => void
  openRunInDrawer: (runId: string) => boolean
  reportBackendError: (action: string, error: unknown) => void
}

function mapJobStatusToTerminalStatus(status: PipelineJobStatus): RunStatus | null {
  switch (status) {
    case "running":
      return "running"
    case "passed":
      return "success"
    case "failed":
      return "failed"
    case "cancelled":
      return "stopped"
    case "queued":
    case "skipped":
      return null
  }
}

function createEmptyPipeline(repositoryId: string): ProjectPipeline {
  return {
    id: `pipeline-${crypto.randomUUID()}`,
    repositoryId,
    stages: [],
    updatedAt: new Date().toISOString(),
  }
}

function mergePipelineRuns(previous: PipelineRun | undefined, incoming: PipelineRun): PipelineRun {
  if (!previous || previous.repositoryId !== incoming.repositoryId) {
    return incoming
  }

  const previousStages = new Map(previous.stages.map((stage) => [stage.stageId, stage]))

  const mergedStages = incoming.stages.map((stage) => {
    const previousStage = previousStages.get(stage.stageId)

    if (!previousStage) return stage

    const previousJobs = new Map(previousStage.jobs.map((job) => [job.jobId, job]))

    const mergedJobs = stage.jobs.map((job) => ({
      ...previousJobs.get(job.jobId),
      ...job,
    }))

    // Preserve jobs that weren't part of this execution.
    const incomingJobIds = new Set(stage.jobs.map((job) => job.jobId))

    const untouchedJobs = previousStage.jobs.filter((job) => !incomingJobIds.has(job.jobId))

    return {
      ...previousStage,
      ...stage,
      jobs: [...mergedJobs, ...untouchedJobs],
    }
  })

  // Preserve stages that weren't part of this execution.
  const incomingStageIds = new Set(incoming.stages.map((stage) => stage.stageId))

  const untouchedStages = previous.stages.filter((stage) => !incomingStageIds.has(stage.stageId))

  return {
    ...previous,
    ...incoming,
    stages: [...mergedStages, ...untouchedStages],
  }
}

export function usePipelineRuns({
  activeContext,
  operations,
  upsertExternalRun,
  openRunInDrawer,
  reportBackendError,
}: UsePipelineRunsOptions) {
  const [pipelinesByRepo, setPipelinesByRepo] = useState<Record<string, ProjectPipeline>>({})
  const [pipelineRunsByRepo, setPipelineRunsByRepo] = useState<Record<string, PipelineRun>>({})
  const [pipelineError, setPipelineError] = useState<string | null>(null)
  const jobOutputBufferRef = useRef<Map<string, string[]>>(new Map())
  const jobTerminalRunsRef = useRef<Map<string, TerminalRun>>(new Map())

  const repositoryId = getCanonicalRepositoryId(activeContext)

  useEffect(() => {
    if (!repositoryId || pipelinesByRepo[repositoryId]) return
    let active = true
    void loadPipeline(repositoryId)
      .then((loaded) => {
        if (!active) return
        setPipelinesByRepo((previous) => {
          if (previous[repositoryId]) return previous
          return {
            ...previous,
            [repositoryId]: loaded ?? createEmptyPipeline(repositoryId),
          }
        })
      })
      .catch((error: unknown) => {
        if (active) reportBackendError("load pipeline definition", error)
      })
    void listPipelineRuns(repositoryId)
      .then((runs) => {
        if (!active || runs.length === 0) return
        setPipelineRunsByRepo((previous) =>
          previous[repositoryId] ? previous : { ...previous, [repositoryId]: runs[0] },
        )
      })
      .catch(() => {
        // Non-fatal: runtime history may be empty.
      })
    return () => {
      active = false
    }
  }, [pipelinesByRepo, reportBackendError, repositoryId])

  const activePipeline =
    (repositoryId ? pipelinesByRepo[repositoryId] : undefined) ?? createEmptyPipeline(repositoryId)

  const activePipelineRun = repositoryId ? (pipelineRunsByRepo[repositoryId] ?? null) : null

  const syncJobTerminalRuns = useCallback(
    (run: PipelineRun) => {
      for (const stage of run.stages) {
        for (const job of stage.jobs) {
          if (!job.processRunId) continue
          const status = mapJobStatusToTerminalStatus(job.status)
          if (!status) continue
          const terminalRun: TerminalRun = {
            id: job.processRunId,
            operationId: job.operationId,
            title: `${stage.stageName}: ${job.operationName}`,
            contextId: run.contextId,
            contextLabel: run.contextLabel,
            branch: run.branch,
            workingDir: run.workingDir,
            command: job.operationName,
            startedAt: job.startedAt ?? run.startedAt,
            status,
            duration: job.endedAt ? "complete" : "running",
            clearCount: 0,
          }
          jobTerminalRunsRef.current.set(job.processRunId, terminalRun)
          upsertExternalRun(terminalRun, { addToDrawer: false })
        }
      }
    },
    [upsertExternalRun],
  )

  const handleChangeStages = useCallback(
    (stages: PipelineStage[]) => {
      if (!repositoryId) return
      setPipelineError(null)
      const nextPipeline: ProjectPipeline = {
        ...activePipeline,
        repositoryId,
        stages,
        updatedAt: new Date().toISOString(),
      }
      setPipelinesByRepo((previous) => ({
        ...previous,
        [repositoryId]: nextPipeline,
      }))
      void savePipeline(nextPipeline)
        .then((saved) => {
          setPipelinesByRepo((previous) => ({
            ...previous,
            [repositoryId]: saved,
          }))
        })
        .catch((error: unknown) => {
          reportBackendError("save pipeline definition", error)
        })
    },
    [activePipeline, reportBackendError, repositoryId],
  )

  const runPipeline = useCallback(
    async (pipeline: ProjectPipeline) => {
      if (!repositoryId || !activeContext.id) return
      setPipelineError(null)
      const runId = `pipeline-run-${Date.now()}`

      try {
        const initialRun = await startPipelineRun(
          runId,
          pipeline,
          activeContext,
          operations,
          (event) => {
            if (event.kind === "runUpdated") {
              setPipelineRunsByRepo((previous) => ({
                ...previous,
                [event.run.repositoryId]: mergePipelineRuns(
                  previous[event.run.repositoryId],
                  event.run,
                ),
              }))
              syncJobTerminalRuns(event.run)
            } else if (event.kind === "jobOutput") {
              const chunks = jobOutputBufferRef.current.get(event.processRunId) ?? []
              chunks.push(event.data)
              jobOutputBufferRef.current.set(event.processRunId, chunks)
              emitTerminalOutput(event.processRunId, event.data)
            }
          },
        )

        setPipelineRunsByRepo((previous) => ({
          ...previous,
          [initialRun.repositoryId]: mergePipelineRuns(
            previous[initialRun.repositoryId],
            initialRun,
          ),
        }))
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error)
        setPipelineError(message)
      }
    },
    [activeContext, operations, repositoryId, syncJobTerminalRuns],
  )

  const handleStartPipeline = useCallback(async () => {
    if (!repositoryId || !activeContext.id) return

    try {
      const savedPipeline = await savePipeline({
        ...activePipeline,
        repositoryId,
      })
      setPipelinesByRepo((previous) => ({
        ...previous,
        [repositoryId]: savedPipeline,
      }))

      await runPipeline(savedPipeline)
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      setPipelineError(message)
    }
  }, [activeContext, activePipeline, repositoryId, runPipeline])

  const handleRetryStage = useCallback(
    async (stageId: string) => {
      const stage = activePipeline.stages.find((item) => item.id === stageId)
      if (!stage) return
      await runPipeline({
        ...activePipeline,
        stages: [stage],
      })
    },
    [activePipeline, runPipeline],
  )

  const handleRetryJob = useCallback(
    async (stageId: string, jobId: string) => {
      const stage = activePipeline.stages.find((item) => item.id === stageId)
      const job = stage?.jobs.find((item) => item.id === jobId)
      if (!stage || !job) return
      await runPipeline({
        ...activePipeline,
        stages: [{ ...stage, jobs: [job] }],
      })
    },
    [activePipeline, runPipeline],
  )

  const handleCancelPipeline = useCallback(
    (runId: string) => {
      void cancelPipelineRun(runId).catch((error: unknown) =>
        reportBackendError("cancel pipeline run", error),
      )
    },
    [reportBackendError],
  )

  const handleInspectJobOutput = useCallback(
    (processRunId: string) => {
      const terminalRun = jobTerminalRunsRef.current.get(processRunId)
      if (terminalRun) {
        upsertExternalRun(terminalRun, { addToDrawer: true })
      }
      const wasRestored = openRunInDrawer(processRunId)
      if (wasRestored) {
        const chunks = jobOutputBufferRef.current.get(processRunId)
        if (chunks && chunks.length > 0) {
          emitTerminalOutput(processRunId, chunks.join(""))
        }
      }
    },
    [openRunInDrawer, upsertExternalRun],
  )

  return {
    activePipeline,
    activePipelineRun,
    pipelineError,
    clearPipelineError: useCallback(() => setPipelineError(null), []),
    handleChangeStages,
    handleStartPipeline,
    handleRetryStage,
    handleRetryJob,
    handleCancelPipeline,
    handleInspectJobOutput,
  }
}
