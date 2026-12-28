import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import {
  clearTerminalOutput,
  discardTerminalOutput,
  emitTerminalOutput,
  registerTerminalOutput,
} from "./terminalOutput"

afterEach(() => {
  discardTerminalOutput("run-1")
})

describe("terminalOutput", () => {
  it("preserves buffered output across remounts (e.g. StrictMode)", () => {
    emitTerminalOutput("run-1", "line 1\r\n")
    emitTerminalOutput("run-1", "line 2\r\n")

    const first = vi.fn()
    const unregisterFirst = registerTerminalOutput("run-1", first)
    expect(first).toHaveBeenNthCalledWith(1, "line 1\r\n")
    expect(first).toHaveBeenNthCalledWith(2, "line 2\r\n")
    unregisterFirst()

    const second = vi.fn()
    const unregisterSecond = registerTerminalOutput("run-1", second)
    expect(second).toHaveBeenNthCalledWith(1, "line 1\r\n")
    expect(second).toHaveBeenNthCalledWith(2, "line 2\r\n")
    unregisterSecond()
  })

  it("clears and discards output history", () => {
    emitTerminalOutput("run-1", "hello")
    clearTerminalOutput("run-1")

    const handler = vi.fn()
    const unregister = registerTerminalOutput("run-1", handler)
    expect(handler).not.toHaveBeenCalled()
    unregister()
  })
})
