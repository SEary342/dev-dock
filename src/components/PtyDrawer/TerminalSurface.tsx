import { useEffect, useRef } from "react"
import { Box } from "@mui/material"
import { FitAddon } from "@xterm/addon-fit"
import { Terminal } from "@xterm/xterm"
import { resizePty } from "../../api"
import { registerTerminalOutput } from "../../terminalOutput"
import type { TerminalRun } from "../../types"

export default function TerminalSurface({ run, visible }: { run: TerminalRun; visible: boolean }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const terminalRef = useRef<Terminal | null>(null)
  const fitAddonRef = useRef<FitAddon | null>(null)

  useEffect(() => {
    if (!containerRef.current) return

    const terminal = new Terminal({
      cursorBlink: true,
      convertEol: true,
      disableStdin: true,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
      fontSize: 12,
      scrollback: 5000,
      theme: {
        background: "#090c10",
        foreground: "#cbd5e1",
        cursor: "#60a5fa",
      },
    })
    const fitAddon = new FitAddon()
    terminal.loadAddon(fitAddon)
    terminal.open(containerRef.current)
    terminal.write(`$ ${run.command}\r\n`)
    terminal.write(`[devdock] cwd: ${run.workingDir} (${run.branch})\r\n`)
    fitAddon.fit()
    terminalRef.current = terminal
    fitAddonRef.current = fitAddon

    const resize = () => {
      fitAddon.fit()
      void resizePty(run.id, terminal.cols, terminal.rows).catch(() => undefined)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(containerRef.current)
    const resizeSubscription = terminal.onResize(({ cols, rows }) => {
      void resizePty(run.id, cols, rows).catch(() => undefined)
    })
    const unregisterOutput = registerTerminalOutput(run.id, (data) => terminal.write(data))

    return () => {
      resizeSubscription.dispose()
      unregisterOutput()
      observer.disconnect()
      fitAddon.dispose()
      terminal.dispose()
      terminalRef.current = null
      fitAddonRef.current = null
    }
  }, [run.id, run.command, run.workingDir, run.branch])

  useEffect(() => {
    const terminal = terminalRef.current
    if (!terminal) return
    if (run.clearCount === 0) return
    terminal.clear()
  }, [run.clearCount])

  useEffect(() => {
    if (!visible) return
    fitAddonRef.current?.fit()
  }, [visible])

  return (
    <Box
      ref={containerRef}
      sx={{
        flex: 1,
        minHeight: 0,
        display: visible ? "block" : "none",
        bgcolor: "#090c10",
        px: 1,
        py: 0.75,
      }}
    />
  )
}
