import type { Operation, TerminalRun, WorkingContext } from "./types"

export function filterContexts(contexts: WorkingContext[], searchValue: string): WorkingContext[] {
  const query = searchValue.trim().toLowerCase()
  if (!query) return contexts
  return contexts.filter(
    (context) =>
      context.label.toLowerCase().includes(query) ||
      context.repoName.toLowerCase().includes(query) ||
      context.branch.toLowerCase().includes(query) ||
      context.path.toLowerCase().includes(query),
  )
}

export function createOperationRun(
  operation: Operation,
  context: WorkingContext,
  command: string,
  id: string,
  startedAt: string,
): TerminalRun {
  return {
    id,
    operationId: operation.id,
    title: operation.name,
    contextId: context.id,
    contextLabel: context.label,
    branch: context.branch,
    workingDir: context.path,
    command,
    startedAt,
    status: "running",
    duration: "0.0s",
    clearCount: 0,
  }
}

export function createAdHocRun(
  command: string,
  context: WorkingContext,
  id: string,
  startedAt: string,
): TerminalRun {
  return {
    id,
    title: command.split(" ")[0] || "Ad hoc",
    contextId: context.id,
    contextLabel: context.label,
    branch: context.branch,
    workingDir: context.path,
    command,
    startedAt,
    status: "running",
    duration: "0.0s",
    clearCount: 0,
  }
}

export function clearRun(runs: TerminalRun[], runId: string): TerminalRun[] {
  return runs.map((run) => (run.id === runId ? { ...run, clearCount: run.clearCount + 1 } : run))
}

export function removeRun(runs: TerminalRun[], runId: string): TerminalRun[] {
  return runs.filter((run) => run.id !== runId)
}

export function moveContextToGroup(
  contexts: WorkingContext[],
  contextId: string,
  groupId: string,
): WorkingContext[] {
  return contexts.map((context) => (context.id === contextId ? { ...context, groupId } : context))
}

export function removeOperation(operations: Operation[], operationId: string): Operation[] {
  return operations.filter((operation) => operation.id !== operationId)
}

export function toggleOperationHidden(operations: Operation[], operationId: string): Operation[] {
  return operations.map((operation) =>
    operation.id === operationId && operation.source === "discovered"
      ? { ...operation, hidden: !operation.hidden }
      : operation,
  )
}
