import { useState, type DragEvent } from "react"
import {
  Badge,
  Box,
  Chip,
  Collapse,
  IconButton,
  InputAdornment,
  CircularProgress,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material"
import CallSplitIcon from "@mui/icons-material/CallSplit"
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft"
import CloseIcon from "@mui/icons-material/Close"
import CodeIcon from "@mui/icons-material/Code"
import CreateNewFolderOutlinedIcon from "@mui/icons-material/CreateNewFolderOutlined"
import ExpandLessIcon from "@mui/icons-material/ExpandLess"
import ExpandMoreIcon from "@mui/icons-material/ExpandMore"
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined"
import MenuIcon from "@mui/icons-material/Menu"
import MoreVertIcon from "@mui/icons-material/MoreVert"
import RefreshIcon from "@mui/icons-material/Refresh"
import SearchIcon from "@mui/icons-material/Search"
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined"
import UnfoldLessIcon from "@mui/icons-material/UnfoldLess"
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore"
import ViewInArIcon from "@mui/icons-material/ViewInAr"
import devdockIcon from "../../assets/devdock-icon.png"
import type { AppSidebarProps } from "./types"

const expandedWidth = 248
const collapsedWidth = 54

type DragState = { type: "group"; id: string } | { type: "context"; id: string } | null

type DropTarget =
  | { type: "group"; id: string; position: "before" | "after" }
  | { type: "group-container"; id: string }
  | { type: "context"; id: string; position: "before" | "after" }
  | null

const getDropPosition = (event: DragEvent<HTMLElement>): "before" | "after" => {
  const rect = event.currentTarget.getBoundingClientRect()
  return event.clientY < rect.top + rect.height / 2 ? "before" : "after"
}

export default function AppSidebar({
  open,
  searchValue,
  searchInputRef,
  groups,
  contexts,
  filteredContexts,
  expandedGroups,
  activeArea,
  activeContext,
  runs,
  scripts,
  onToggleOpen,
  onRefreshRepositories,
  refreshingRepositories,
  onSearchChange,
  onCreateGroup,
  onToggleGroup,
  onSetAllGroupsExpanded,
  onOpenGroupMenu,
  onReorderGroups,
  onSelectContext,
  onOpenContext,
  onOpenContextMenu,
  onMoveContextToGroup,
  onReorderContext,
  onSetActiveArea,
}: AppSidebarProps) {
  const [ungroupedExpanded, setUngroupedExpanded] = useState(true)
  const [dragState, setDragState] = useState<DragState>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget>(null)
  const groupIds = new Set(groups.map((group) => group.id))
  const ungroupedContexts = filteredContexts.filter(
    (context) => !context.groupId || !groupIds.has(context.groupId),
  )
  const anyGroupExpanded =
    groups.some((group) => expandedGroups[group.id] ?? true) ||
    (ungroupedContexts.length > 0 && ungroupedExpanded)

  const clearDragState = () => {
    setDragState(null)
    setDropTarget(null)
  }

  const renderContext = (context: (typeof contexts)[number]) => {
    const selected = activeArea === "project" && activeContext.id === context.id
    const isRunning = runs.some((run) => run.contextId === context.id && run.status === "running")
    const isDragging = dragState?.type === "context" && dragState.id === context.id
    const isDropBefore =
      dropTarget?.type === "context" &&
      dropTarget.id === context.id &&
      dropTarget.position === "before"
    const isDropAfter =
      dropTarget?.type === "context" &&
      dropTarget.id === context.id &&
      dropTarget.position === "after"
    const effectiveGroupId = groupIds.has(context.groupId) ? context.groupId : ""
    const button = (
      <ListItemButton
        selected={selected}
        onClick={() => onSelectContext(context.id)}
        sx={{
          minHeight: open ? 40 : 38,
          py: 0.5,
          px: open ? 1 : 0,
          pr: open ? 10 : 0,
          justifyContent: open ? "flex-start" : "center",
          pl: open ? 1 : 0,
          width: "100%",
          minWidth: 0,
        }}
      >
        <ListItemIcon
          sx={{
            minWidth: open ? 28 : 0,
            mr: open ? 1.25 : 0,
            justifyContent: "center",
            color: selected ? "primary.light" : "text.secondary",
          }}
        >
          <Badge
            color="info"
            variant="dot"
            invisible={!isRunning}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          >
            {context.isWorktree ? (
              <CallSplitIcon sx={{ fontSize: 21 }} />
            ) : (
              <FolderOutlinedIcon sx={{ fontSize: 21 }} />
            )}
          </Badge>
        </ListItemIcon>
        {open && (
          <ListItemText
            sx={{ minWidth: 0 }}
            primary={
              <Typography variant="body2" noWrap sx={{ fontWeight: selected ? 600 : 500 }}>
                {context.label}
              </Typography>
            }
            secondary={context.branch}
            slotProps={{
              secondary: {
                variant: "caption",
                noWrap: true,
                sx: { minWidth: 0, fontFamily: "monospace", fontSize: "0.68rem" },
              },
            }}
          />
        )}
      </ListItemButton>
    )

    return (
      <ListItem
        key={context.id}
        disablePadding
        draggable={open}
        onDragStart={(event) => {
          if (!open) return
          event.stopPropagation()
          event.dataTransfer.effectAllowed = "move"
          event.dataTransfer.setData("text/plain", context.id)
          setDragState({ type: "context", id: context.id })
        }}
        onDragOver={(event) => {
          if (!open || dragState?.type !== "context" || dragState.id === context.id) return
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = "move"
          setDropTarget({
            type: "context",
            id: context.id,
            position: getDropPosition(event),
          })
        }}
        onDrop={(event) => {
          if (!open || dragState?.type !== "context" || dragState.id === context.id) return
          event.preventDefault()
          event.stopPropagation()
          onReorderContext(dragState.id, context.id, getDropPosition(event), effectiveGroupId)
          clearDragState()
        }}
        onDragEnd={clearDragState}
        sx={{
          position: "relative",
          minWidth: 0,
          mb: 0.25,
          opacity: isDragging ? 0.5 : 1,
          borderTop: 2,
          borderBottom: 2,
          borderTopColor: isDropBefore ? "primary.main" : "transparent",
          borderBottomColor: isDropAfter ? "primary.main" : "transparent",
          "& .ctx-actions": { opacity: 0, transition: "opacity 120ms ease" },
          "&:hover .ctx-actions, &:focus-within .ctx-actions": { opacity: 1 },
        }}
      >
        {open ? (
          <>
            {button}
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                right: 4,
                transform: "translateY(-50%)",
                display: "flex",
                alignItems: "center",
                gap: 0,
                zIndex: 1,
              }}
            >
              <Tooltip title={`Open ${context.label} in VS Code`}>
                <IconButton
                  size="small"
                  className="ctx-actions"
                  aria-label={`Open ${context.label} in VS Code`}
                  onClick={(event) => {
                    event.stopPropagation()
                    onOpenContext(context)
                  }}
                  sx={{ p: 0.25, width: 24, height: 24 }}
                >
                  <CodeIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
              <IconButton
                size="small"
                className="ctx-actions"
                aria-label={`Actions for ${context.label}`}
                onClick={(event) => {
                  event.stopPropagation()
                  onOpenContextMenu(event.currentTarget, context)
                }}
                sx={{ p: 0.25, width: 24, height: 24 }}
              >
                <MoreVertIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Box>
          </>
        ) : (
          <Tooltip
            title={`${context.label} (${context.branch}) — ${context.path}`}
            placement="right"
            disableInteractive
          >
            {button}
          </Tooltip>
        )}
      </ListItem>
    )
  }

  return (
    <Box
      component="nav"
      aria-label="Workspace navigation"
      sx={{
        width: open ? expandedWidth : collapsedWidth,
        flexShrink: 0,
        borderRight: 1,
        borderColor: "divider",
        bgcolor: "background.paper",
        display: "flex",
        flexDirection: "column",
        transition: "width 160ms ease",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          height: 44,
          px: open ? 1.25 : 0.75,
          display: "flex",
          alignItems: "center",
          justifyContent: open ? "space-between" : "center",
          borderBottom: 1,
          borderColor: "divider",
          flexShrink: 0,
        }}
      >
        {open ? (
          <>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
              <Box
                component="img"
                src={devdockIcon}
                alt="DevDock"
                sx={{ width: 26, height: 26, flexShrink: 0 }}
              />
              <Typography variant="subtitle2" noWrap sx={{ letterSpacing: "0.02em" }}>
                DevDock
              </Typography>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.25 }}>
              <Tooltip title="Refresh repositories">
                <span>
                  <IconButton
                    size="small"
                    aria-label="Refresh repositories"
                    onClick={onRefreshRepositories}
                    disabled={refreshingRepositories}
                  >
                    {refreshingRepositories ? (
                      <CircularProgress size={14} />
                    ) : (
                      <RefreshIcon fontSize="small" />
                    )}
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Collapse sidebar">
                <IconButton size="small" aria-label="Collapse sidebar" onClick={onToggleOpen}>
                  <ChevronLeftIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          </>
        ) : (
          <Tooltip title="Expand sidebar" placement="right">
            <IconButton
              size="small"
              aria-label="Expand sidebar"
              onClick={onToggleOpen}
              sx={{ p: 0.5 }}
            >
              <MenuIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      <Box sx={{ p: 1, borderBottom: 1, borderColor: "divider", flexShrink: 0 }}>
        {open ? (
          <Box sx={{ display: "flex", alignItems: "center" }}>
            <TextField
              fullWidth
              size="small"
              inputRef={searchInputRef}
              placeholder="Filter repos..."
              value={searchValue}
              onChange={(event) => onSearchChange(event.target.value)}
              slotProps={{
                htmlInput: { "aria-label": "Filter repositories" },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                    </InputAdornment>
                  ),
                  endAdornment: searchValue ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="Clear filter"
                        onClick={() => onSearchChange("")}
                        sx={{ p: 0.25 }}
                      >
                        <CloseIcon sx={{ fontSize: 14 }} />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                },
              }}
            />
          </Box>
        ) : (
          <Tooltip title="Filter repositories" placement="right">
            <IconButton
              size="small"
              aria-label="Filter repositories"
              onClick={() => {
                onToggleOpen()
                window.setTimeout(() => searchInputRef.current?.focus(), 180)
              }}
              sx={{ width: "100%" }}
            >
              <SearchIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      {open && (
        <Box
          sx={{
            minHeight: 36,
            px: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: 1,
            borderColor: "divider",
            flexShrink: 0,
          }}
        >
          <Typography variant="overline" color="text.secondary">
            Projects
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.25 }}>
            {groups.length > 0 && (
              <Tooltip title={anyGroupExpanded ? "Collapse all groups" : "Expand all groups"}>
                <IconButton
                  size="small"
                  aria-label={anyGroupExpanded ? "Collapse all groups" : "Expand all groups"}
                  onClick={() => {
                    const nextExpanded = !anyGroupExpanded
                    onSetAllGroupsExpanded(nextExpanded)
                    setUngroupedExpanded(nextExpanded)
                  }}
                  sx={{ width: 28, height: 28 }}
                >
                  {anyGroupExpanded ? (
                    <UnfoldLessIcon sx={{ fontSize: 17 }} />
                  ) : (
                    <UnfoldMoreIcon sx={{ fontSize: 17 }} />
                  )}
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title="New group">
              <IconButton
                size="small"
                aria-label="Create group"
                onClick={onCreateGroup}
                sx={{ width: 28, height: 28 }}
              >
                <CreateNewFolderOutlinedIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      )}

      <Box
        sx={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", px: 0.75, py: 0.75 }}
      >
        {open ? (
          <>
            {groups.map((group) => {
              const items = filteredContexts.filter((context) => context.groupId === group.id)
              if (searchValue.trim() && items.length === 0) return null
              const isExpanded = expandedGroups[group.id] ?? true
              const isGroupDragging = dragState?.type === "group" && dragState.id === group.id
              const isGroupDropBefore =
                dropTarget?.type === "group" &&
                dropTarget.id === group.id &&
                dropTarget.position === "before"
              const isGroupDropAfter =
                dropTarget?.type === "group" &&
                dropTarget.id === group.id &&
                dropTarget.position === "after"
              const isContextDropOnGroup =
                dropTarget?.type === "group-container" && dropTarget.id === group.id

              return (
                <Box key={group.id} sx={{ mb: 1 }}>
                  <Box
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move"
                      event.dataTransfer.setData("text/plain", group.id)
                      setDragState({ type: "group", id: group.id })
                    }}
                    onDragOver={(event) => {
                      if (!dragState) return
                      if (dragState.type === "group" && dragState.id !== group.id) {
                        event.preventDefault()
                        event.dataTransfer.dropEffect = "move"
                        setDropTarget({
                          type: "group",
                          id: group.id,
                          position: getDropPosition(event),
                        })
                      } else if (dragState.type === "context") {
                        event.preventDefault()
                        event.dataTransfer.dropEffect = "move"
                        setDropTarget({ type: "group-container", id: group.id })
                      }
                    }}
                    onDrop={(event) => {
                      if (!dragState) return
                      event.preventDefault()
                      if (dragState.type === "group" && dragState.id !== group.id) {
                        onReorderGroups(dragState.id, group.id, getDropPosition(event))
                      } else if (dragState.type === "context") {
                        onMoveContextToGroup(dragState.id, group.id)
                      }
                      clearDragState()
                    }}
                    onDragEnd={clearDragState}
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      opacity: isGroupDragging ? 0.5 : 1,
                      bgcolor: isContextDropOnGroup ? "action.hover" : undefined,
                      borderTop: 2,
                      borderBottom: 2,
                      borderTopColor: isGroupDropBefore ? "primary.main" : "transparent",
                      borderBottomColor: isGroupDropAfter ? "primary.main" : "transparent",
                      "& .group-actions": { opacity: 0, transition: "opacity 120ms ease" },
                      "&:hover .group-actions, &:focus-within .group-actions": { opacity: 1 },
                    }}
                  >
                    <ListItemButton
                      onClick={() => onToggleGroup(group.id)}
                      sx={{ py: 0.35, px: 1, minHeight: 28, flex: 1 }}
                    >
                      <Typography variant="overline" color="text.secondary" noWrap sx={{ flex: 1 }}>
                        {group.name} ({items.length})
                      </Typography>
                      {isExpanded ? (
                        <ExpandLessIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                      ) : (
                        <ExpandMoreIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                      )}
                    </ListItemButton>
                    <IconButton
                      size="small"
                      className="group-actions"
                      aria-label={`Manage group ${group.name}`}
                      onClick={(event) => onOpenGroupMenu(event.currentTarget, group)}
                      sx={{ p: 0.25, mr: 0.25 }}
                    >
                      <MoreVertIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </Box>
                  <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                    <List dense disablePadding sx={{ mt: 0.25 }}>
                      {items.length > 0 ? (
                        items.map(renderContext)
                      ) : (
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          sx={{ display: "block", px: 1.25, py: 0.5, fontStyle: "italic" }}
                        >
                          Empty group — use item menu to move repos here
                        </Typography>
                      )}
                    </List>
                  </Collapse>
                </Box>
              )
            })}
            {ungroupedContexts.length > 0 &&
              (groups.length === 0 ? (
                <List dense disablePadding>
                  {ungroupedContexts.map(renderContext)}
                </List>
              ) : (
                <Box sx={{ mb: 1 }}>
                  <ListItemButton
                    onClick={() => setUngroupedExpanded((previous) => !previous)}
                    onDragOver={(event) => {
                      if (dragState?.type !== "context") return
                      event.preventDefault()
                      event.dataTransfer.dropEffect = "move"
                      setDropTarget({ type: "group-container", id: "" })
                    }}
                    onDrop={(event) => {
                      if (dragState?.type !== "context") return
                      event.preventDefault()
                      onMoveContextToGroup(dragState.id, "")
                      clearDragState()
                    }}
                    sx={{
                      py: 0.35,
                      px: 1,
                      minHeight: 28,
                      flex: 1,
                      bgcolor:
                        dropTarget?.type === "group-container" && dropTarget.id === ""
                          ? "action.hover"
                          : undefined,
                    }}
                  >
                    <Typography variant="overline" color="text.secondary" noWrap sx={{ flex: 1 }}>
                      Ungrouped ({ungroupedContexts.length})
                    </Typography>
                    {ungroupedExpanded ? (
                      <ExpandLessIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                    ) : (
                      <ExpandMoreIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                    )}
                  </ListItemButton>
                  <Collapse in={ungroupedExpanded} timeout="auto" unmountOnExit>
                    <List dense disablePadding sx={{ mt: 0.25 }}>
                      {ungroupedContexts.map(renderContext)}
                    </List>
                  </Collapse>
                </Box>
              ))}
          </>
        ) : (
          <List dense disablePadding>
            {filteredContexts.map(renderContext)}
          </List>
        )}

        {open &&
          filteredContexts.length === 0 &&
          (refreshingRepositories && contexts.length === 0 ? (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                px: 1,
                py: 2,
                color: "text.secondary",
              }}
            >
              <CircularProgress size={16} />
              <Typography variant="caption" color="text.secondary">
                Scanning repositories...
              </Typography>
            </Box>
          ) : (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ display: "block", px: 1, py: 2 }}
            >
              No matching repositories or worktrees.
            </Typography>
          ))}
        {!open && refreshingRepositories && contexts.length === 0 && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 1.5 }}>
            <CircularProgress size={16} aria-label="Scanning repositories" />
          </Box>
        )}
      </Box>

      <Box component="hr" sx={{ m: 0, border: 0, borderTop: 1, borderColor: "divider" }} />

      <List dense sx={{ p: 0.75, flexShrink: 0 }}>
        {[
          {
            area: "docker" as const,
            label: "Docker",
            icon: <ViewInArIcon sx={{ fontSize: 17 }} />,
          },
          {
            area: "scripts" as const,
            label: "Script Library",
            icon: <CodeIcon sx={{ fontSize: 17 }} />,
          },
          {
            area: "app-settings" as const,
            label: "App Settings",
            icon: <SettingsOutlinedIcon sx={{ fontSize: 17 }} />,
          },
        ].map((item) => (
          <ListItem
            key={item.area}
            disablePadding
            sx={{ mb: item.area === "app-settings" ? 0 : 0.25 }}
          >
            <Tooltip title={open ? "" : item.label} placement="right" disableInteractive>
              <ListItemButton
                selected={activeArea === item.area}
                onClick={() => onSetActiveArea(item.area)}
                sx={{
                  minHeight: 34,
                  px: open ? 1 : 0,
                  justifyContent: open ? "flex-start" : "center",
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: 0,
                    mr: open ? 1.25 : 0,
                    justifyContent: "center",
                    color: activeArea === item.area ? "primary.light" : "text.secondary",
                  }}
                >
                  {item.icon}
                </ListItemIcon>
                {open && (
                  <ListItemText
                    primary={item.label}
                    slotProps={{ primary: { variant: "body2" } }}
                  />
                )}
                {open && item.area === "scripts" && (
                  <Chip label={scripts.length} variant="outlined" />
                )}
              </ListItemButton>
            </Tooltip>
          </ListItem>
        ))}
      </List>
    </Box>
  )
}
