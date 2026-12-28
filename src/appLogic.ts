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

export function sortContextsByOrder(
  contexts: WorkingContext[],
  contextOrder: string[],
): WorkingContext[] {
  if (contextOrder.length === 0) return contexts
  const orderIndex = new Map(contextOrder.map((id, index) => [id, index]))

  return [...contexts].sort((a, b) => {
    const indexA = orderIndex.get(a.id)
    const indexB = orderIndex.get(b.id)
    if (indexA !== undefined && indexB !== undefined) return indexA - indexB
    if (indexA !== undefined) return -1
    if (indexB !== undefined) return 1
    return 0
  })
}

export function reorderListById<T extends { id: string }>(
  items: T[],
  draggedId: string,
  targetId: string,
  position: "before" | "after",
): T[] {
  if (draggedId === targetId) return items
  const draggedIndex = items.findIndex((item) => item.id === draggedId)
  const targetIndex = items.findIndex((item) => item.id === targetId)
  if (draggedIndex === -1 || targetIndex === -1) return items

  const next = [...items]
  const [dragged] = next.splice(draggedIndex, 1)
  const updatedTargetIndex = next.findIndex((item) => item.id === targetId)
  const insertAt = position === "before" ? updatedTargetIndex : updatedTargetIndex + 1
  next.splice(insertAt, 0, dragged)
  return next
}

export function moveContextToPosition(
  contexts: WorkingContext[],
  draggedId: string,
  targetId: string,
  position: "before" | "after",
  targetGroupId?: string,
): WorkingContext[] {
  const reordered = reorderListById(contexts, draggedId, targetId, position)
  if (targetGroupId === undefined) return reordered
  return moveContextToGroup(reordered, draggedId, targetGroupId)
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

export function getCanonicalRepositoryId(
  context: Pick<WorkingContext, "commonGitDir" | "path">,
): string {
  return context.commonGitDir.trim() || context.path.trim()
}
