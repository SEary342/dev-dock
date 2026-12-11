import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material"
import { type DockerContainer, type DockerImage } from "./types"

type DockerDialogsProps = {
  removeContainer: DockerContainer | null
  removeImage: DockerImage | null
  pullDialogOpen: boolean
  pullImageName: string
  pulling: boolean
  onCloseRemoveContainer: () => void
  onCloseRemoveImage: () => void
  onClosePullDialog: () => void
  onConfirmRemoveContainer: () => void
  onConfirmRemoveImage: () => void
  onPullImageNameChange: (value: string) => void
  onPullImage: () => void
}

export function DockerDialogs({
  removeContainer,
  removeImage,
  pullDialogOpen,
  pullImageName,
  pulling,
  onCloseRemoveContainer,
  onCloseRemoveImage,
  onClosePullDialog,
  onConfirmRemoveContainer,
  onConfirmRemoveImage,
  onPullImageNameChange,
  onPullImage,
}: DockerDialogsProps) {
  return (
    <>
      <Dialog open={Boolean(removeContainer)} onClose={onCloseRemoveContainer}>
        <DialogTitle>Remove container?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Remove <strong>{removeContainer?.name}</strong> from the mock Docker environment? This
            action cannot be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={onCloseRemoveContainer}>Cancel</Button>
          <Button color="error" variant="contained" onClick={onConfirmRemoveContainer}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(removeImage)}
        onClose={onCloseRemoveImage}
        aria-labelledby="remove-image-title"
      >
        <DialogTitle id="remove-image-title">Remove image?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Remove{" "}
            <strong>
              {removeImage?.repository}:{removeImage?.tag}
            </strong>{" "}
            from the mock image list?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={onCloseRemoveImage}>Cancel</Button>
          <Button color="error" variant="contained" onClick={onConfirmRemoveImage}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={pullDialogOpen}
        onClose={() => !pulling && onClosePullDialog()}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle>Pull image</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 1.5 }}>
            Add an image to the local mock list. Pull progress will be connected to Docker Engine
            later.
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Image"
            placeholder="nginx:1.27-alpine"
            value={pullImageName}
            onChange={(event) => onPullImageNameChange(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && !pulling && onPullImage()}
            disabled={pulling}
          />
          {pulling && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1.5 }}>
              <CircularProgress size={16} />
              <Typography variant="caption" color="text.secondary">
                Simulating image pull…
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClosePullDialog} disabled={pulling}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={onPullImage}
            disabled={!pullImageName.trim() || pulling}
          >
            Pull
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
