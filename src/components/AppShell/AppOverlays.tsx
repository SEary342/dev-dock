import { useMemo } from "react"
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  ListItemIcon,
  Menu,
  MenuItem,
  Snackbar,
  TextField,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import CodeIcon from "@mui/icons-material/Code"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import DriveFileMoveOutlinedIcon from "@mui/icons-material/DriveFileMoveOutlined"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import FolderOffOutlinedIcon from "@mui/icons-material/FolderOffOutlined"
import FolderOpenIcon from "@mui/icons-material/FolderOpen"
import RegisterOperationDialog from "../RegisterOperationDialog"
import { getDesktopOS, getOpenInDirLabel } from "./utils"
import type { ContextGroup, LibraryScript, Operation, WorkingContext } from "../../types"

type GroupDialog = { mode: "create" } | { mode: "rename"; group: ContextGroup } | null

type AppOverlaysProps = {
  openEditorError: string | null
  groupMenu: { anchorEl: HTMLElement; group: ContextGroup } | null
  groupMenuHasContexts: boolean
  contextMenu: { anchorEl: HTMLElement; context: WorkingContext } | null
  groups: ContextGroup[]
  groupDialog: GroupDialog
  groupNameInput: string
  registerDialogOpen: boolean
  activeContext: WorkingContext
  trustPromptContextId: string
  scripts: LibraryScript[]
  scriptLibraryPath: string
  onCloseEditorError: () => void
  onCloseGroupMenu: () => void
  onOpenGroupInVSCode: (group: ContextGroup) => void
  onRevealGroupInFileManager: (group: ContextGroup) => void
  onRenameGroup: (group: ContextGroup) => void
  onDeleteGroup: (groupId: string) => void
  onCloseContextMenu: () => void
  onRegisterInContext: (context: WorkingContext) => void
  onRevealInFileManager: (context: WorkingContext) => void
  onMoveContext: (contextId: string, groupId: string) => void
  onCloseGroupDialog: () => void
  onGroupNameChange: (name: string) => void
  onSaveGroup: (event: React.FormEvent) => void
  onCloseRegisterDialog: () => void
  onRegisterOperation: (operation: Operation) => void
  onCloseTrustPrompt: () => void
  onTrustPromptContext: (contextId: string) => void
}

export default function AppOverlays({
  openEditorError,
  groupMenu,
  groupMenuHasContexts,
  contextMenu,
  groups,
  groupDialog,
  groupNameInput,
  registerDialogOpen,
  activeContext,
  trustPromptContextId,
  scripts,
  scriptLibraryPath,
  onCloseEditorError,
  onCloseGroupMenu,
  onOpenGroupInVSCode,
  onRevealGroupInFileManager,
  onRenameGroup,
  onDeleteGroup,
  onCloseContextMenu,
  onRegisterInContext,
  onRevealInFileManager,
  onMoveContext,
  onCloseGroupDialog,
  onGroupNameChange,
  onSaveGroup,
  onCloseRegisterDialog,
  onRegisterOperation,
  onCloseTrustPrompt,
  onTrustPromptContext,
}: AppOverlaysProps) {
  const desktopOS = useMemo(() => getDesktopOS(), [])
  const openDirLabel = useMemo(() => getOpenInDirLabel(desktopOS), [desktopOS])
  const openAllInDirLabel = useMemo(() => getOpenInDirLabel(desktopOS, true), [desktopOS])
  const contextHasAssignedGroup = Boolean(contextMenu?.context.groupId)
  const moveTargets = groups.filter((group) => group.id !== contextMenu?.context.groupId)

  return (
    <>
      <Snackbar
        open={Boolean(openEditorError)}
        autoHideDuration={6000}
        onClose={onCloseEditorError}
      >
        <Alert severity="error" onClose={onCloseEditorError}>
          {openEditorError}
        </Alert>
      </Snackbar>

      <Menu
        anchorEl={groupMenu?.anchorEl ?? null}
        open={Boolean(groupMenu)}
        onClose={onCloseGroupMenu}
      >
        <MenuItem
          disabled={!groupMenuHasContexts}
          onClick={() => groupMenu && onOpenGroupInVSCode(groupMenu.group)}
        >
          <ListItemIcon>
            <CodeIcon fontSize="small" />
          </ListItemIcon>
          Open all in VS Code
        </MenuItem>
        <MenuItem
          disabled={!groupMenuHasContexts}
          onClick={() => groupMenu && onRevealGroupInFileManager(groupMenu.group)}
        >
          <ListItemIcon>
            <FolderOpenIcon fontSize="small" />
          </ListItemIcon>
          {openAllInDirLabel}
        </MenuItem>
        <Divider />
        <MenuItem onClick={() => groupMenu && onRenameGroup(groupMenu.group)}>
          <ListItemIcon>
            <EditOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Rename group
        </MenuItem>
        <MenuItem onClick={() => groupMenu && onDeleteGroup(groupMenu.group.id)}>
          <ListItemIcon>
            <DeleteOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Delete group
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={contextMenu?.anchorEl ?? null}
        open={Boolean(contextMenu)}
        onClose={onCloseContextMenu}
      >
        <MenuItem onClick={() => contextMenu && onRegisterInContext(contextMenu.context)}>
          <ListItemIcon>
            <AddIcon fontSize="small" />
          </ListItemIcon>
          Register script in {contextMenu?.context.repoName}
        </MenuItem>
        <MenuItem onClick={() => contextMenu && onRevealInFileManager(contextMenu.context)}>
          <ListItemIcon>
            <FolderOpenIcon fontSize="small" />
          </ListItemIcon>
          {openDirLabel}
        </MenuItem>
        {(contextHasAssignedGroup || moveTargets.length > 0) && <Divider />}
        {contextHasAssignedGroup && (
          <MenuItem onClick={() => contextMenu && onMoveContext(contextMenu.context.id, "")}>
            <ListItemIcon>
              <FolderOffOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Remove from group
          </MenuItem>
        )}
        {moveTargets.map((group) => (
          <MenuItem
            key={group.id}
            onClick={() => contextMenu && onMoveContext(contextMenu.context.id, group.id)}
          >
            <ListItemIcon>
              <DriveFileMoveOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Move to {group.name}
          </MenuItem>
        ))}
      </Menu>

      <Dialog open={Boolean(groupDialog)} onClose={onCloseGroupDialog} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={onSaveGroup}>
          <DialogTitle>
            {groupDialog?.mode === "rename" ? "Rename Group" : "New Custom Group"}
          </DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              fullWidth
              size="small"
              margin="dense"
              label="Group Name"
              placeholder="e.g. Client Services"
              value={groupNameInput}
              onChange={(event) => onGroupNameChange(event.target.value)}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={onCloseGroupDialog}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={!groupNameInput.trim()}>
              {groupDialog?.mode === "rename" ? "Save" : "Create"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <RegisterOperationDialog
        open={registerDialogOpen}
        onClose={onCloseRegisterDialog}
        context={activeContext}
        scripts={scripts}
        scriptLibraryPath={scriptLibraryPath}
        onRegister={onRegisterOperation}
      />

      <Dialog
        open={Boolean(trustPromptContextId)}
        onClose={onCloseTrustPrompt}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Trust this repository?</DialogTitle>
        <DialogContent>
          <Alert severity="warning">
            Repository scripts and commands can modify files, access credentials, and run arbitrary
            code. Only trust repositories you review and trust.
          </Alert>
          <DialogContentText sx={{ mt: 2 }}>
            Trust{" "}
            <Box component="span" sx={{ fontFamily: "monospace" }}>
              {activeContext.path}
            </Box>
            ?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={onCloseTrustPrompt}>Not Now</Button>
          <Button
            variant="contained"
            color="warning"
            onClick={() => onTrustPromptContext(trustPromptContextId)}
          >
            Trust Repository
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
