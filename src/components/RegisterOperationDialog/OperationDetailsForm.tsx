import {
  Box,
  Button,
  FormControlLabel,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material"
import AddIcon from "@mui/icons-material/Add"
import DeleteOutlinedIcon from "@mui/icons-material/DeleteOutlined"
import type { OperationCategory } from "../../types"
import type { OperationDetailsFormProps } from "./types"
import { categories } from "./utils"

export default function OperationDetailsForm({
  repoName,
  name,
  category,
  description,
  mode,
  repoOnly,
  destructive,
  draftArgs,
  onNameChange,
  onCategoryChange,
  onDescriptionChange,
  onModeChange,
  onRepoOnlyChange,
  onDestructiveChange,
  onAddDraftArg,
  onUpdateDraftArg,
  onRemoveDraftArg,
}: OperationDetailsFormProps) {
  return (
    <>
      <Box sx={{ display: "flex", gap: 1.5 }}>
        <TextField
          size="small"
          fullWidth
          required
          label="Operation Name"
          placeholder="e.g. Run Test Suite"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
        />
        <TextField
          select
          size="small"
          label="Category"
          value={category}
          onChange={(event) => onCategoryChange(event.target.value as OperationCategory)}
          sx={{ width: 150, flexShrink: 0 }}
        >
          {categories.map((item) => (
            <MenuItem key={item} value={item}>
              {item}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      <TextField
        size="small"
        fullWidth
        label="Description"
        placeholder="What does this command or script do?"
        value={description}
        onChange={(event) => onDescriptionChange(event.target.value)}
      />

      <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
        <TextField
          select
          size="small"
          label="Lifecycle"
          value={mode}
          onChange={(event) => onModeChange(event.target.value as "one-shot" | "long-running")}
          sx={{ width: 170 }}
        >
          <MenuItem value="one-shot">One-shot</MenuItem>
          <MenuItem value="long-running">Long-running PTY</MenuItem>
        </TextField>

        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={repoOnly}
              onChange={(event) => onRepoOnlyChange(event.target.checked)}
            />
          }
          label={<Typography variant="body2">Only for {repoName}</Typography>}
        />

        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={destructive}
              onChange={(event) => onDestructiveChange(event.target.checked)}
            />
          }
          label={<Typography variant="body2">Modifies state</Typography>}
        />
      </Box>

      <Box>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            mb: 0.75,
          }}
        >
          <Typography variant="overline" color="text.secondary">
            Typed Arguments ({draftArgs.length})
          </Typography>
          <Button size="small" startIcon={<AddIcon fontSize="small" />} onClick={onAddDraftArg}>
            Add Argument
          </Button>
        </Box>
        {draftArgs.length > 0 && (
          <Stack spacing={1}>
            {draftArgs.map((arg, index) => (
              <Box key={index} sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                <TextField
                  size="small"
                  placeholder="Label"
                  value={arg.label}
                  onChange={(event) => onUpdateDraftArg(index, { label: event.target.value })}
                  sx={{ flex: 1 }}
                />
                <TextField
                  size="small"
                  placeholder="--flag"
                  value={arg.flag}
                  onChange={(event) => onUpdateDraftArg(index, { flag: event.target.value })}
                  sx={{ width: 100 }}
                  slotProps={{
                    htmlInput: { style: { fontFamily: "monospace", fontSize: 12 } },
                  }}
                />
                <TextField
                  select
                  size="small"
                  value={arg.type}
                  onChange={(event) =>
                    onUpdateDraftArg(index, {
                      type: event.target.value as "text" | "boolean" | "number",
                    })
                  }
                  sx={{ width: 105 }}
                >
                  <MenuItem value="text">Text</MenuItem>
                  <MenuItem value="number">Number</MenuItem>
                  <MenuItem value="boolean">Bool</MenuItem>
                </TextField>
                <IconButton
                  size="small"
                  aria-label="Remove argument"
                  onClick={() => onRemoveDraftArg(index)}
                >
                  <DeleteOutlinedIcon fontSize="small" />
                </IconButton>
              </Box>
            ))}
          </Stack>
        )}
      </Box>
    </>
  )
}
