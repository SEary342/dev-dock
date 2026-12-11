import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  ListItemIcon,
  Menu,
  MenuItem,
  Snackbar,
  TextField,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import DriveFileMoveOutlinedIcon from "@mui/icons-material/DriveFileMoveOutlined"
import EditOutlinedIcon from "@mui/icons-material/EditOutlined"
import RegisterOperationDialog from "../RegisterOperationDialog"
import type { ContextGroup, LibraryScript, Operation, WorkingContext } from "../../types"

type GroupDialog = { mode: "create" } | { mode: "rename"; group: ContextGroup } | null

type AppOverlaysProps = {
  openEditorError: string | null
  groupMenu: { anchorEl: HTMLElement; group: ContextGroup } | null
  contextMenu: { anchorEl: HTMLElement; context: WorkingContext } | null
  groups: ContextGroup[]
  groupDialog: GroupDialog
  groupNameInput: string
  registerDialogOpen: boolean
  activeContext: WorkingContext
  scripts: LibraryScript[]
  scriptLibraryPath: string
  onCloseEditorError: () => void
  onCloseGroupMenu: () => void
  onRenameGroup: (group: ContextGroup) => void
  onDeleteGroup: (groupId: string) => void
  onCloseContextMenu: () => void
  onRegisterInContext: (context: WorkingContext) => void
  onMoveContext: (contextId: string, groupId: string) => void
  onCloseGroupDialog: () => void
  onGroupNameChange: (name: string) => void
  onSaveGroup: (event: React.FormEvent) => void
  onCloseRegisterDialog: () => void
  onRegisterOperation: (operation: Operation) => void
}

export default function AppOverlays({
  openEditorError,
  groupMenu,
  contextMenu,
  groups,
  groupDialog,
  groupNameInput,
  registerDialogOpen,
  activeContext,
  scripts,
  scriptLibraryPath,
  onCloseEditorError,
  onCloseGroupMenu,
  onRenameGroup,
  onDeleteGroup,
  onCloseContextMenu,
  onRegisterInContext,
  onMoveContext,
  onCloseGroupDialog,
  onGroupNameChange,
  onSaveGroup,
  onCloseRegisterDialog,
  onRegisterOperation,
}: AppOverlaysProps) {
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
        <MenuItem onClick={() => groupMenu && onRenameGroup(groupMenu.group)}>
          <ListItemIcon>
            <EditOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Rename group
        </MenuItem>
        <MenuItem
          disabled={groups.length <= 1}
          onClick={() => groupMenu && onDeleteGroup(groupMenu.group.id)}
        >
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
        <Divider />
        {groups
          .filter((group) => group.id !== contextMenu?.context.groupId)
          .map((group) => (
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
    </>
  )
}
