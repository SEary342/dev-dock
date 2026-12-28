import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import { ProjectCheckPipelineDesigner } from "./ProjectCheckPipelineDesigner"
import type { Operation, PipelineRun, PipelineStage, WorkingContext } from "../../types"

const context: WorkingContext = {
  id: "/repos/dev-dock",
  repoName: "dev-dock",
  label: "dev-dock",
  branch: "main",
  path: "/repos/dev-dock",
  commonGitDir: "/repos/dev-dock/.git",
  isWorktree: false,
  repoTypes: ["Rust"],
  fileTypes: {},
  groupId: "",
  tags: [],
  trusted: true,
}

const operations: Operation[] = [
  {
    id: "op-lint",
    name: "Lint",
    category: "Quality",
    description: "Run linter",
    source: "discovered",
    discoveredFrom: "package-json",
    discoveredTaskName: "lint",
    ownerRepo: "dev-dock",
    mode: "one-shot",
    args: [],
    presets: [],
  },
  {
    id: "op-clean",
    name: "Clean",
    category: "Maintenance",
    description: "Clean artifacts",
    source: "discovered",
    discoveredFrom: "makefile",
    discoveredTaskName: "clean",
    ownerRepo: "dev-dock",
    mode: "one-shot",
    destructive: true,
    args: [],
    presets: [],
  },
]

const stages: PipelineStage[] = [
  {
    id: "stage-1",
    name: "Checks",
    jobs: [
      { id: "job-1", operationId: "op-lint" },
      { id: "job-passed", operationId: "op-clean" },
    ],
  },
  {
    id: "stage-2",
    name: "Cleanup",
    jobs: [{ id: "job-2", operationId: "op-clean" }],
  },
]

afterEach(() => {
  cleanup()
})

describe("ProjectCheckPipelineDesigner", () => {
  it("prompts trust before running an untrusted context", () => {
    const onRequestTrust = vi.fn()
    const onStartPipeline = vi.fn()

    render(
      <ProjectCheckPipelineDesigner
        context={{ ...context, trusted: false }}
        operations={operations}
        stages={stages}
        pipelineRun={null}
        confirmModifyingOps={true}
        onRequestTrust={onRequestTrust}
        onChangeStages={vi.fn()}
        onStartPipeline={onStartPipeline}
        onRetryStage={vi.fn()}
        onRetryJob={vi.fn()}
        onCancelPipeline={vi.fn()}
        onInspectJobOutput={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Run pipeline" }))
    expect(onRequestTrust).toHaveBeenCalledWith(context.id)
    expect(onStartPipeline).not.toHaveBeenCalled()
  })

  it("adds run controls for stages and jobs without run results", () => {
    const onRetryStage = vi.fn()
    const onRetryJob = vi.fn()

    render(
      <ProjectCheckPipelineDesigner
        context={context}
        operations={operations}
        stages={stages}
        pipelineRun={null}
        confirmModifyingOps={false}
        onRequestTrust={vi.fn()}
        onChangeStages={vi.fn()}
        onStartPipeline={vi.fn()}
        onRetryStage={onRetryStage}
        onRetryJob={onRetryJob}
        onCancelPipeline={vi.fn()}
        onInspectJobOutput={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Run Checks" }))
    expect(onRetryStage).toHaveBeenCalledWith("stage-1")
    fireEvent.click(screen.getByRole("button", { name: "Run Lint" }))
    expect(onRetryJob).toHaveBeenCalledWith("stage-1", "job-1")
  })

  it("requires confirmation for destructive operations when confirmModifyingOps is enabled", () => {
    const onStartPipeline = vi.fn()

    render(
      <ProjectCheckPipelineDesigner
        context={context}
        operations={operations}
        stages={stages}
        pipelineRun={null}
        confirmModifyingOps={true}
        onRequestTrust={vi.fn()}
        onChangeStages={vi.fn()}
        onStartPipeline={onStartPipeline}
        onRetryStage={vi.fn()}
        onRetryJob={vi.fn()}
        onCancelPipeline={vi.fn()}
        onInspectJobOutput={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Run pipeline" }))
    expect(screen.getByText("Confirm modifying pipeline")).toBeTruthy()
    expect(onStartPipeline).not.toHaveBeenCalled()

    const runButtons = screen.getAllByRole("button", { name: "Run pipeline" })
    fireEvent.click(runButtons[runButtons.length - 1])
    expect(onStartPipeline).toHaveBeenCalledTimes(1)
  })

  it("renders failed/skipped stage results and opens per-job output", () => {
    const onInspectJobOutput = vi.fn()
    const onCancelPipeline = vi.fn()
    const onRetryStage = vi.fn()
    const onRetryJob = vi.fn()

    const failedRun: PipelineRun = {
      runId: "pr-1",
      pipelineId: "p-1",
      pipelineUpdatedAt: "2026-01-01T00:00:00.000Z",
      repositoryId: "/repos/dev-dock/.git",
      contextId: context.id,
      contextLabel: context.label,
      workingDir: context.path,
      branch: context.branch,
      status: "failed",
      startedAt: "2026-01-01T00:00:00.000Z",
      endedAt: "2026-01-01T00:00:05.000Z",
      stages: [
        {
          stageId: "stage-1",
          stageName: "Checks",
          status: "failed",
          jobs: [
            {
              jobId: "job-1",
              operationId: "op-lint",
              operationName: "Lint",
              processRunId: "pr-1:job-1",
              status: "failed",
              exitCode: 1,
              errorSummary: "Exited with code 1",
            },
            {
              jobId: "job-passed",
              operationId: "op-clean",
              operationName: "Clean",
              status: "passed",
            },
          ],
        },
        {
          stageId: "stage-2",
          stageName: "Cleanup",
          status: "skipped",
          jobs: [
            {
              jobId: "job-2",
              operationId: "op-clean",
              operationName: "Clean",
              status: "skipped",
            },
          ],
        },
      ],
    }

    render(
      <ProjectCheckPipelineDesigner
        context={context}
        operations={operations}
        stages={stages}
        pipelineRun={failedRun}
        confirmModifyingOps={false}
        onRequestTrust={vi.fn()}
        onChangeStages={vi.fn()}
        onStartPipeline={vi.fn()}
        onRetryStage={onRetryStage}
        onRetryJob={onRetryJob}
        onCancelPipeline={onCancelPipeline}
        onInspectJobOutput={onInspectJobOutput}
      />,
    )

    expect(screen.getByText("Exited with code 1")).toBeTruthy()
    expect(screen.getAllByText("Skipped").length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole("button", { name: "View output for Lint" }))
    expect(onInspectJobOutput).toHaveBeenCalledWith("pr-1:job-1")
    fireEvent.click(screen.getByRole("button", { name: "Retry Checks" }))
    expect(onRetryStage).toHaveBeenCalledWith("stage-1")
    fireEvent.click(screen.getByRole("button", { name: "Retry Lint" }))
    expect(onRetryJob).toHaveBeenCalledWith("stage-1", "job-1")
    fireEvent.click(screen.getAllByRole("button", { name: "Retry Clean" })[0])
    expect(onRetryJob).toHaveBeenCalledWith("stage-1", "job-passed")
  })

  it("allows cancelling an active pipeline run", () => {
    const onCancelPipeline = vi.fn()
    const runningRun: PipelineRun = {
      runId: "pr-2",
      pipelineId: "p-1",
      pipelineUpdatedAt: "2026-01-01T00:00:00.000Z",
      repositoryId: "/repos/dev-dock/.git",
      contextId: context.id,
      contextLabel: context.label,
      workingDir: context.path,
      branch: context.branch,
      status: "running",
      startedAt: "2026-01-01T00:00:00.000Z",
      stages: [
        {
          stageId: "stage-1",
          stageName: "Checks",
          status: "running",
          jobs: [
            {
              jobId: "job-1",
              operationId: "op-lint",
              operationName: "Lint",
              processRunId: "pr-2:job-1",
              status: "running",
            },
          ],
        },
      ],
    }

    render(
      <ProjectCheckPipelineDesigner
        context={context}
        operations={operations}
        stages={stages}
        pipelineRun={runningRun}
        confirmModifyingOps={false}
        onRequestTrust={vi.fn()}
        onChangeStages={vi.fn()}
        onStartPipeline={vi.fn()}
        onRetryStage={vi.fn()}
        onRetryJob={vi.fn()}
        onCancelPipeline={onCancelPipeline}
        onInspectJobOutput={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(onCancelPipeline).toHaveBeenCalledWith("pr-2")
  })
})
