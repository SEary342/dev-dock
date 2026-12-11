import type { AdHocKind, OperationArg, OperationCategory } from "../../types"
import type { DraftArg } from "./types"

export const categories: OperationCategory[] = [
  "Quality",
  "Dev",
  "Build",
  "Containers",
  "Maintenance",
]

export const defaultCodeByKind: Record<AdHocKind, string> = {
  command: "npm run test",
  python: 'import os\nprint("Running in", os.getcwd())',
  shell: "#!/usr/bin/env bash\nset -euo pipefail\npwd",
}

export function buildOperationArgs(draftArgs: DraftArg[]): OperationArg[] {
  return draftArgs
    .filter((item) => item.label.trim() && item.flag.trim())
    .map((item, index) => ({
      key: `arg_${index}_${item.label
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")}`,
      label: item.label.trim(),
      flag: item.flag.trim(),
      type: item.type,
      defaultValue:
        item.type === "boolean"
          ? item.defaultValue === "true"
          : item.type === "number"
            ? Number(item.defaultValue) || 0
            : item.defaultValue,
    }))
}
