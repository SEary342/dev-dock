type TerminalOutputHandler = (data: string) => void

const handlers = new Map<string, TerminalOutputHandler>()
const pending = new Map<string, string[]>()

export function registerTerminalOutput(runId: string, handler: TerminalOutputHandler) {
  handlers.set(runId, handler)
  const buffered = pending.get(runId) ?? []
  pending.delete(runId)
  for (const data of buffered) handler(data)
  return () => {
    if (handlers.get(runId) === handler) handlers.delete(runId)
  }
}

export function emitTerminalOutput(runId: string, data: string) {
  const handler = handlers.get(runId)
  if (handler) {
    handler(data)
  } else {
    const buffered = pending.get(runId) ?? []
    buffered.push(data)
    pending.set(runId, buffered)
  }
}

export function clearTerminalOutput(runId: string) {
  pending.delete(runId)
}

export function discardTerminalOutput(runId: string) {
  handlers.delete(runId)
  pending.delete(runId)
}
