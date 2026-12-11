import {
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material"
import DeleteIcon from "@mui/icons-material/Delete"
import { type DockerContainer, type DockerImage } from "./types"

type ImagesViewProps = {
  containers: DockerContainer[]
  images: DockerImage[]
  onRemoveImage: (image: DockerImage) => void
}

export function ImagesView({ containers, images, onRemoveImage }: ImagesViewProps) {
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Docker images">
        <TableHead>
          <TableRow>
            <TableCell>Repository:tag</TableCell>
            <TableCell>Image ID</TableCell>
            <TableCell>Size</TableCell>
            <TableCell>Created</TableCell>
            <TableCell>Containers</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {images.map((image) => {
            const containerCount = containers.filter(
              (container) => container.image === `${image.repository}:${image.tag}`,
            ).length
            return (
              <TableRow key={image.id} hover>
                <TableCell>
                  <Typography variant="body2" sx={{ fontFamily: "monospace" }}>
                    {image.repository}:{image.tag}
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontFamily: "monospace" }}
                  >
                    {image.imageId}
                  </Typography>
                </TableCell>
                <TableCell>{image.size}</TableCell>
                <TableCell>{image.createdAt}</TableCell>
                <TableCell>{containerCount}</TableCell>
                <TableCell align="right">
                  <Tooltip title="Remove image">
                    <span>
                      <IconButton
                        size="small"
                        aria-label={`Remove ${image.repository}:${image.tag}`}
                        disabled={containerCount > 0}
                        onClick={() => onRemoveImage(image)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </TableCell>
              </TableRow>
            )
          })}
          {images.length === 0 && (
            <TableRow>
              <TableCell colSpan={6}>
                <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                  No images are available in this Docker context.
                </Typography>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  )
}
