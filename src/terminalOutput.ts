type TerminalOutputHandler = (data: string) => void

const handlers = new Map<string, TerminalOutputHandler>()
const history = new Map<string, string[]>()

export function registerTerminalOutput(runId: string, handler: TerminalOutputHandler) {
  handlers.set(runId, handler)
  const buffered = history.get(runId) ?? []
  for (const data of buffered) handler(data)
  return () => {
    if (handlers.get(runId) === handler) handlers.delete(runId)
  }
}

export function emitTerminalOutput(runId: string, data: string) {
  const chunks = history.get(runId) ?? []
  chunks.push(data)
  history.set(runId, chunks)

  const handler = handlers.get(runId)
  if (handler) {
    handler(data)
  }
}

export function clearTerminalOutput(runId: string) {
  history.delete(runId)
}

export function discardTerminalOutput(runId: string) {
  handlers.delete(runId)
  history.delete(runId)
}
