import { Box } from "@mui/material"
import DockerWorkspace from "../DockerWorkspace"
import OperationsWorkspace from "../OperationsWorkspace"
import { ProjectCheckPipelineDesigner } from "../ProjectCheckPipelineDesigner"
import PtyDrawer from "../PtyDrawer"
import { AppSettingsView, ProjectSettingsPanel, ScriptLibraryView } from "../SecondaryViews"
import type { PrimaryWorkspaceProps } from "./types"

export default function PrimaryWorkspace({
  activeArea,
  projectTab,
  activeContext,
  groups,
  operations,
  scripts,
  scriptLibraryPath,
  uvBinary,
  confirmModifyingOps,
  runs,
  terminalRuns,
  activeCheckPipeline,
  activePipelineRun,
  pipelineError,
  selectedScriptId,
  globalSettings,
  ptyOpen,
  activeRunId,
  onRunOperation,
  onStopRun,
  onClearRun,
  onCloseRun,
  onCloseAllRuns,
  onInspectScript,
  onOpenRegisterDialog,
  onRemoveOperation,
  onToggleHidden,
  onUpdateOperation,
  onChangeGroup,
  onChangeTrust,
  onRequestTrust,
  onChangePipeline,
  onStartPipeline,
  onRetryStage,
  onRetryJob,
  onCancelPipeline,
  onClearPipelineError,
  onInspectJobOutput,
  onSelectScript,
  onAddScript,
  onOpenGlobalSettings,
  onUpdateGlobalSettings,
  onGlobalSettingsError,
  onTogglePty,
  onSelectRun,
  onRunAdHoc,
}: PrimaryWorkspaceProps) {
  return (
    <Box
      component="main"
      sx={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <Box sx={{ flex: 1, minHeight: 0, display: "flex", overflow: "hidden" }}>
        {activeArea === "docker" && <DockerWorkspace />}

        {activeArea === "project" && projectTab === "operations" && (
          <OperationsWorkspace
            context={activeContext}
            operations={operations}
            scripts={scripts}
            scriptLibraryPath={scriptLibraryPath}
            uvBinary={uvBinary}
            confirmModifyingOps={confirmModifyingOps}
            runs={runs}
            trusted={activeContext.trusted}
            onRunOperation={onRunOperation}
            onStopRun={onStopRun}
            onInspectScript={onInspectScript}
            onOpenRegisterDialog={onOpenRegisterDialog}
            onRemoveOperation={onRemoveOperation}
            onToggleHidden={onToggleHidden}
            onUpdateOperation={onUpdateOperation}
          />
        )}

        {activeArea === "project" && projectTab === "settings" && (
          <ProjectSettingsPanel
            context={activeContext}
            groups={groups}
            operations={operations}
            onChangeGroup={onChangeGroup}
            onOpenRegisterDialog={onOpenRegisterDialog}
            onRemoveOperation={onRemoveOperation}
            onChangeTrust={onChangeTrust}
          />
        )}

        {activeArea === "project" && projectTab === "pipeline" && (
          <ProjectCheckPipelineDesigner
            context={activeContext}
            operations={operations}
            stages={activeCheckPipeline}
            pipelineRun={activePipelineRun}
            confirmModifyingOps={confirmModifyingOps}
            errorMessage={pipelineError}
            onClearError={onClearPipelineError}
            onRequestTrust={onRequestTrust}
            onChangeStages={onChangePipeline}
            onStartPipeline={onStartPipeline}
            onRetryStage={onRetryStage}
            onRetryJob={onRetryJob}
            onCancelPipeline={onCancelPipeline}
            onInspectJobOutput={onInspectJobOutput}
          />
        )}

        {activeArea === "scripts" && (
          <ScriptLibraryView
            scripts={scripts}
            operations={operations}
            selectedScriptId={selectedScriptId}
            scriptLibraryPath={scriptLibraryPath}
            onSelectScript={onSelectScript}
            onAddScript={onAddScript}
            onOpenGlobalSettings={onOpenGlobalSettings}
          />
        )}

        {activeArea === "app-settings" && (
          <AppSettingsView
            settings={globalSettings}
            onUpdateSettings={onUpdateGlobalSettings}
            onPickerError={onGlobalSettingsError}
          />
        )}
      </Box>

      <PtyDrawer
        open={ptyOpen}
        onToggleOpen={onTogglePty}
        runs={terminalRuns}
        activeRunId={activeRunId}
        onSelectRun={onSelectRun}
        onStopRun={onStopRun}
        onClearRun={onClearRun}
        onCloseRun={onCloseRun}
        onCloseAllRuns={onCloseAllRuns}
        activeContext={activeContext}
        onRunAdHoc={onRunAdHoc}
      />
    </Box>
  )
}
