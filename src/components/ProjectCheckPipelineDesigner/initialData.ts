import type { CheckPipelineStage } from "./types"

export const initialDevDockCheckPipeline: CheckPipelineStage[] = [
  {
    id: "stage-fast-checks",
    name: "Fast checks",
    jobs: [
      { id: "job-build", operationId: "op-discovered-pkg-build" },
      { id: "job-rust-check", operationId: "op-devdock-cargo-check" },
    ],
  },
  {
    id: "stage-tests",
    name: "Tests",
    jobs: [{ id: "job-test-suite", operationId: "op-devdock-npm-test" }],
  },
]
