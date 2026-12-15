import { useMemo, useState } from "react"
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material"
import type { Operation, OperationArgValue } from "../../types"
import OperationInspector from "./OperationInspector"
import OperationList from "./OperationList"
import type { OperationsWorkspaceProps } from "./types"
import {
  buildArgDefaults,
  formatCommandPreview,
  getLatestRunByOperation,
  getSourceBadgeText,
} from "./utils"

export default function OperationsWorkspace({
  context,
  operations,
  scripts,
  scriptLibraryPath,
  uvBinary,
  confirmModifyingOps,
  runs,
  trusted,
  onRunOperation,
  onStopRun,
  onInspectScript,
  onOpenRegisterDialog,
  onRemoveOperation,
  onToggleHidden,
  onUpdateOperation,
}: OperationsWorkspaceProps) {
  const [selectedOpId, setSelectedOpId] = useState(operations[0]?.id ?? "")
  const [opQuery, setOpQuery] = useState("")
  const [showHidden, setShowHidden] = useState(false)
  const [argValuesByOp, setArgValuesByOp] = useState<
    Record<string, Record<string, OperationArgValue>>
  >({})
  const [activePresetByOp, setActivePresetByOp] = useState<Record<string, string>>({})
  const [confirmOp, setConfirmOp] = useState<Operation | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null)
  const [selectedSource, setSelectedSource] = useState<string | null>(null)

  const repoOperations = useMemo(
    () => operations.filter((op) => !op.ownerRepo || op.ownerRepo === context.repoName),
    [context.repoName, operations],
  )

  const categoryOptions = useMemo(() => {
    const values = new Set<string>()
    for (const op of repoOperations) {
      const category = op.category?.trim()
      if (category) values.add(category)
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b))
  }, [repoOperations])

  const sourceOptions = useMemo(() => {
    const values = new Set<string>()
    for (const op of repoOperations) {
      const source = getSourceBadgeText(op)?.trim()
      if (source) values.add(source)
    }
    return Array.from(values).sort((a, b) => a.localeCompare(b))
  }, [repoOperations])

  const hiddenCount = useMemo(
    () => repoOperations.filter((op) => op.hidden).length,
    [repoOperations],
  )

  const lastRunByOperation = useMemo(() => getLatestRunByOperation(runs), [runs])

  const filteredOps = useMemo(() => {
    const query = opQuery.trim().toLowerCase()
    return repoOperations.filter((op) => {
      if (!showHidden && op.hidden) return false

      const category = (op.category ?? "").trim()
      const source = (getSourceBadgeText(op) ?? "").trim()

      if (selectedCategory && category.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false
      }
      if (selectedSource && source.toLowerCase() !== selectedSource.toLowerCase()) {
        return false
      }

      if (!query) return true

      const name = (op.name ?? "").toLowerCase()
      const description = (op.description ?? "").toLowerCase()

      return (
        name.includes(query) ||
        category.toLowerCase().includes(query) ||
        source.toLowerCase().includes(query) ||
        description.includes(query)
      )
    })
  }, [opQuery, repoOperations, selectedCategory, selectedSource, showHidden])

  const selectedOp = filteredOps.find((op) => op.id === selectedOpId) ?? filteredOps[0] ?? null
  const selectedLastRun = selectedOp ? lastRunByOperation.get(selectedOp.id) : undefined

  const currentValues = selectedOp
    ? (argValuesByOp[selectedOp.id] ?? buildArgDefaults(selectedOp))
    : {}

  const script =
    selectedOp?.source === "script-library"
      ? scripts.find((item) => item.id === selectedOp.scriptId)
      : undefined

  const commandPreview = selectedOp
    ? formatCommandPreview(selectedOp, script, scriptLibraryPath, uvBinary, currentValues)
    : ""

  const activeRunForOp = selectedOp
    ? runs.find(
        (run) =>
          run.contextId === context.id &&
          run.operationId === selectedOp.id &&
          run.status === "running",
      )
    : undefined

  const setArgValue = (opId: string, key: string, value: OperationArgValue) => {
    const base =
      argValuesByOp[opId] ??
      (selectedOp ? buildArgDefaults(selectedOp) : ({} as Record<string, OperationArgValue>))
    setArgValuesByOp((prev) => ({
      ...prev,
      [opId]: { ...base, [key]: value },
    }))
    setActivePresetByOp((prev) => ({ ...prev, [opId]: "" }))
  }

  const applyPreset = (op: Operation, presetId: string) => {
    const preset = op.presets.find((item) => item.id === presetId)
    if (!preset) return
    setArgValuesByOp((prev) => ({
      ...prev,
      [op.id]: { ...buildArgDefaults(op), ...preset.values },
    }))
    setActivePresetByOp((prev) => ({ ...prev, [op.id]: presetId }))
  }

  const resetArgs = (op: Operation) => {
    setArgValuesByOp((prev) => ({
      ...prev,
      [op.id]: buildArgDefaults(op),
    }))
    setActivePresetByOp((prev) => ({
      ...prev,
      [op.id]: op.presets[0]?.id ?? "",
    }))
  }

  const triggerRun = (op: Operation) => {
    const values = argValuesByOp[op.id] ?? buildArgDefaults(op)
    const opScript =
      op.source === "script-library" ? scripts.find((item) => item.id === op.scriptId) : undefined
    const command = formatCommandPreview(op, opScript, scriptLibraryPath, uvBinary, values)
    if (op.destructive && confirmModifyingOps) {
      setConfirmOp(op)
      return
    }
    onRunOperation(op, values, command)
  }

  const confirmRun = () => {
    if (!confirmOp) return
    const values = argValuesByOp[confirmOp.id] ?? buildArgDefaults(confirmOp)
    const opScript =
      confirmOp.source === "script-library"
        ? scripts.find((item) => item.id === confirmOp.scriptId)
        : undefined
    const command = formatCommandPreview(confirmOp, opScript, scriptLibraryPath, uvBinary, values)
    onRunOperation(confirmOp, values, command)
    setConfirmOp(null)
  }

  return (
    <Box sx={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
      <OperationList
        operations={filteredOps}
        runs={runs}
        contextId={context.id}
        selectedOperationId={selectedOp?.id}
        query={opQuery}
        showHidden={showHidden}
        hiddenCount={hiddenCount}
        lastRunByOperation={lastRunByOperation}
        onQueryChange={setOpQuery}
        onShowHiddenChange={() => setShowHidden((prev) => !prev)}
        onSelectOperation={setSelectedOpId}
        onQuickRun={triggerRun}
        trusted={trusted}
        onOpenRegisterDialog={onOpenRegisterDialog}
        categoryOptions={categoryOptions}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        sourceOptions={sourceOptions}
        selectedSource={selectedSource}
        onSelectSource={setSelectedSource}
      />

      {selectedOp ? (
        <OperationInspector
          operation={selectedOp}
          script={script}
          context={context}
          values={currentValues}
          activePresetId={activePresetByOp[selectedOp.id] ?? ""}
          commandPreview={commandPreview}
          lastRun={selectedLastRun}
          activeRun={activeRunForOp}
          onSetArgValue={(key, value) => setArgValue(selectedOp.id, key, value)}
          onApplyPreset={(presetId) => applyPreset(selectedOp, presetId)}
          onResetArgs={() => resetArgs(selectedOp)}
          onRun={() => triggerRun(selectedOp)}
          onStopRun={onStopRun}
          onInspectScript={onInspectScript}
          onRemoveOperation={onRemoveOperation}
          onToggleHidden={onToggleHidden}
          onUpdateOperation={onUpdateOperation}
          trusted={trusted}
        />
      ) : (
        <Box sx={{ flex: 1, minWidth: 0, overflow: "auto", p: 2 }}>
          <Box component="span" sx={{ color: "text.secondary" }}>
            Select an operation to configure and run it.
          </Box>
        </Box>
      )}

      <Dialog open={Boolean(confirmOp)} onClose={() => setConfirmOp(null)}>
        <DialogTitle>Confirm Modifying Operation</DialogTitle>
        <DialogContent>
          <DialogContentText variant="body2">
            Run <strong>{confirmOp?.name}</strong> inside{" "}
            <Box component="span" sx={{ fontFamily: "monospace" }}>
              {context.path}
            </Box>
            ?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOp(null)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={confirmRun}>
            Confirm & Run
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
