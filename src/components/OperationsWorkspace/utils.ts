import type {
  DiscoveryOrigin,
  LibraryScript,
  Operation,
  OperationArgValue,
  RunStatus,
  TerminalRun,
} from "../../types"
import { discoveryOriginLabels, operationSourceLabels } from "../../config"

export function getSourceBadgeText(operation: Operation): string {
  if (operation.source === "discovered" && operation.discoveredFrom) {
    return discoveryOriginLabels[operation.discoveredFrom]
  }
  return operationSourceLabels[operation.source]
}

function formatDiscoveredCommand(
  origin: DiscoveryOrigin | undefined,
  taskName: string | undefined,
  uvBinary: string,
): string {
  const task = taskName || "default"
  switch (origin) {
    case "package-json":
      return `npm run ${task}`
    case "pyproject-poe":
      return `${uvBinary} run poe ${task}`
    case "pyproject-nox":
      return `${uvBinary} run nox -s ${task}`
    case "pyproject-taskipy":
      return `${uvBinary} run task ${task}`
    case "makefile":
      return `make ${task}`
    case "justfile":
      return `just ${task}`
    case "shell-script":
      return `bash ${task}`
    default:
      return task
  }
}

export function getRunStatusLabel(status: RunStatus): string {
  switch (status) {
    case "success":
      return "Succeeded"
    case "failed":
      return "Failed"
    case "running":
      return "Running"
    case "stopped":
      return "Stopped"
  }
}

export function getRunStatusColor(status: RunStatus): "success" | "error" | "info" | "default" {
  switch (status) {
    case "success":
      return "success"
    case "failed":
      return "error"
    case "running":
      return "info"
    case "stopped":
      return "default"
  }
}

export function getRunStatusTextColor(status: RunStatus): string {
  switch (status) {
    case "success":
      return "success.main"
    case "failed":
      return "error.main"
    case "running":
      return "info.main"
    case "stopped":
      return "text.disabled"
  }
}

export function formatRunTimestamp(timestamp: string, compact = false): string {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return "Unknown time"
  return date.toLocaleString(
    undefined,
    compact ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" } : undefined,
  )
}

export function buildArgDefaults(operation: Operation): Record<string, OperationArgValue> {
  const defaults: Record<string, OperationArgValue> = {}
  for (const arg of operation.args) {
    defaults[arg.key] = arg.defaultValue
  }
  return defaults
}

export function formatCommandPreview(
  operation: Operation,
  script: LibraryScript | undefined,
  scriptLibraryPath: string,
  uvBinary: string,
  values: Record<string, OperationArgValue>,
): string {
  const argParts: string[] = []
  for (const arg of operation.args) {
    const val = values[arg.key]
    if (arg.type === "boolean") {
      if (val === true) argParts.push(arg.flag)
    } else if (val !== "" && val !== undefined) {
      const str = String(val)
      argParts.push(str.includes(" ") ? `${arg.flag} "${str}"` : `${arg.flag} ${str}`)
    }
  }

  let prefix = ""
  if (operation.source === "script-library") {
    const scriptPath = script
      ? `${scriptLibraryPath}/${script.relativePath}`
      : `${scriptLibraryPath}/${operation.scriptId ?? "script"}`
    prefix =
      script?.runtime === "uv"
        ? `${uvBinary} run ${scriptPath}`
        : script?.runtime === "node"
          ? `node ${scriptPath}`
          : scriptPath
  } else if (operation.source === "discovered") {
    prefix = formatDiscoveredCommand(
      operation.discoveredFrom,
      operation.discoveredTaskName,
      uvBinary,
    )
  } else if (operation.source === "local-project") {
    const path = operation.projectScriptPath ?? "./script.sh"
    const runtime = operation.projectRuntime ?? "bash"
    prefix =
      runtime === "uv"
        ? `${uvBinary} run ${path}`
        : runtime === "node"
          ? `node ${path}`
          : runtime === "bash"
            ? `bash ${path}`
            : path
  } else {
    const kind = operation.adHocKind ?? "command"
    const raw = operation.adHocCommand ?? ""
    if (kind === "command") {
      prefix = raw.trim() || "echo"
    } else if (kind === "python") {
      const firstLine = raw.split("\n")[0]?.trim() || "..."
      prefix = `${uvBinary} run - <<'PY' (${firstLine})`
    } else {
      const firstLine = raw.split("\n")[0]?.trim() || "..."
      prefix = `bash -lc "${firstLine.replace(/"/g, '\\"')}"`
    }
  }

  return [prefix, ...argParts].join(" ")
}

export function getLatestRunByOperation(runs: TerminalRun[]): Map<string, TerminalRun> {
  const latestRuns = new Map<string, TerminalRun>()
  for (const run of runs) {
    if (!run.operationId) continue
    const current = latestRuns.get(run.operationId)
    if (!current || Date.parse(run.startedAt) > Date.parse(current.startedAt)) {
      latestRuns.set(run.operationId, run)
    }
  }
  return latestRuns
}
