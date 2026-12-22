import type { DiscoveryOrigin, OperationSource } from "./types"

export const discoveryOriginLabels: Record<DiscoveryOrigin, string> = {
  "package-json": "package.json",
  "pyproject-poe": "pyproject (poe)",
  "pyproject-nox": "noxfile.py",
  "pyproject-taskipy": "pyproject (taskipy)",
  makefile: "Makefile",
  justfile: "justfile",
  "shell-script": "Shell script",
}

export const operationSourceLabels: Record<OperationSource, string> = {
  "script-library": "Script Library",
  discovered: "Auto-Discovered",
  "local-project": "Local Project Script",
  "ad-hoc": "Ad Hoc",
}
