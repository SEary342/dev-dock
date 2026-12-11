import { useState } from "react";
import {
  AppBar,
  Box,
  Collapse,
  Divider,
  Drawer,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import SearchIcon from "@mui/icons-material/Search";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import TerminalOutlinedIcon from "@mui/icons-material/TerminalOutlined";

type Repository = {
  id: string;
  name: string;
  path: string;
};

type RepositoryGroup = {
  id: string;
  name: string;
  repositories: Repository[];
};

const repositoryGroups: RepositoryGroup[] = [
  {
    id: "pinned",
    name: "Pinned",
    repositories: [
      { id: "dev-dock", name: "dev-dock", path: "~/Code/dev-dock" },
      { id: "api-service", name: "api-service", path: "~/Code/api-service" },
    ],
  },
  {
    id: "recent",
    name: "Recent",
    repositories: [
      { id: "web-client", name: "web-client", path: "~/Code/web-client" },
      { id: "dotfiles", name: "dotfiles", path: "~/Code/dotfiles" },
    ],
  },
];

const drawerWidth = 280;
const collapsedDrawerWidth = 64;

function App() {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [searchValue, setSearchValue] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    pinned: true,
    recent: true,
  });
  const [activeRepository, setActiveRepository] = useState(repositoryGroups[0].repositories[0]);
  const [taskRunnerOpen, setTaskRunnerOpen] = useState(false);
  const [repoMenu, setRepoMenu] = useState<{
    anchorEl: HTMLElement;
    repository: Repository;
  } | null>(null);
  const currentDrawerWidth = drawerOpen ? drawerWidth : collapsedDrawerWidth;

  const openTaskRunner = (repository: Repository) => {
    setActiveRepository(repository);
    setTaskRunnerOpen(true);
    setRepoMenu(null);
  };

  const openRepositorySettings = (repository: Repository) => {
    setActiveRepository(repository);
    setTaskRunnerOpen(false);
    setRepoMenu(null);
  };

  const renderRepository = (repository: Repository) => (
    <ListItem
      key={repository.id}
      disablePadding
      secondaryAction={
        drawerOpen ? (
          <IconButton
            edge="end"
            size="small"
            aria-label={`More options for ${repository.name}`}
            onClick={(event) => {
              event.stopPropagation();
              setRepoMenu({ anchorEl: event.currentTarget, repository });
            }}
          >
            <MoreVertIcon fontSize="small" />
          </IconButton>
        ) : undefined
      }
    >
      <Tooltip title={drawerOpen ? "" : repository.name} placement="right" disableInteractive>
        <ListItemButton
          selected={activeRepository.id === repository.id}
          onClick={() => setActiveRepository(repository)}
          sx={{
            minHeight: 48,
            justifyContent: drawerOpen ? "initial" : "center",
            px: 1.5,
            borderRadius: 1,
          }}
        >
          <ListItemIcon
            sx={{
              minWidth: 0,
              mr: drawerOpen ? 1.5 : 0,
              justifyContent: "center",
            }}
          >
            <FolderOutlinedIcon fontSize="small" />
          </ListItemIcon>
          {drawerOpen && (
            <ListItemText
              primary={repository.name}
              secondary={repository.path}
              slotProps={{
                primary: { noWrap: true, variant: "body2" },
                secondary: { noWrap: true, variant: "caption" },
              }}
            />
          )}
        </ListItemButton>
      </Tooltip>
    </ListItem>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar
        position="fixed"
        color="default"
        elevation={0}
        sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}
      >
        <Toolbar sx={{ minHeight: 64 }}>
          <IconButton
            edge="start"
            color="inherit"
            aria-label={drawerOpen ? "Collapse navigation" : "Expand navigation"}
            onClick={() => setDrawerOpen((open) => !open)}
            sx={{ mr: 2 }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" component="div" sx={{ fontWeight: 600 }}>
            Dev Dock
          </Typography>
          <Box sx={{ flexGrow: 1 }} />
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1,
              color: "text.secondary",
            }}
          >
            <FolderOutlinedIcon fontSize="small" />
            <Typography variant="body2">{activeRepository.name}</Typography>
          </Box>
        </Toolbar>
      </AppBar>

      <Drawer
        variant="permanent"
        sx={{
          width: currentDrawerWidth,
          flexShrink: 0,
          whiteSpace: "nowrap",
          transition: (theme) =>
            theme.transitions.create("width", {
              easing: theme.transitions.easing.sharp,
              duration: theme.transitions.duration.standard,
            }),
          "& .MuiDrawer-paper": {
            width: currentDrawerWidth,
            boxSizing: "border-box",
            overflowX: "hidden",
            top: 64,
            height: "calc(100% - 64px)",
            transition: (theme) =>
              theme.transitions.create("width", {
                easing: theme.transitions.easing.sharp,
                duration: theme.transitions.duration.standard,
              }),
          },
        }}
      >
        <Box sx={{ p: 1.5 }}>
          {drawerOpen ? (
            <TextField
              fullWidth
              size="small"
              placeholder="Search repositories"
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              slotProps={{
                htmlInput: { "aria-label": "Search repositories" },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
          ) : (
            <Tooltip title="Search repositories" placement="right">
              <IconButton
                aria-label="Search repositories"
                onClick={() => setDrawerOpen(true)}
                sx={{ width: 40, height: 40 }}
              >
                <SearchIcon />
              </IconButton>
            </Tooltip>
          )}
        </Box>
        <Divider />

        {drawerOpen && (
          <Typography variant="caption" color="text.secondary" sx={{ px: 2, pt: 1.5 }}>
            Example repositories
          </Typography>
        )}
        <List sx={{ px: 1, py: 1 }}>
          {drawerOpen
            ? repositoryGroups.map((group) => (
                <Box key={group.id} sx={{ mb: 1 }}>
                  <ListItemButton
                    onClick={() =>
                      setExpandedGroups((groups) => ({
                        ...groups,
                        [group.id]: !groups[group.id],
                      }))
                    }
                    sx={{ minHeight: 40, px: 1.5, borderRadius: 1 }}
                  >
                    <ListItemText
                      primary={group.name}
                      slotProps={{
                        primary: {
                          variant: "overline",
                          color: "text.secondary",
                          sx: { fontWeight: 600 },
                        },
                      }}
                    />
                    {expandedGroups[group.id] ? (
                      <ExpandLessIcon fontSize="small" />
                    ) : (
                      <ExpandMoreIcon fontSize="small" />
                    )}
                  </ListItemButton>
                  <Collapse in={expandedGroups[group.id]} timeout="auto" unmountOnExit>
                    <List disablePadding>{group.repositories.map(renderRepository)}</List>
                  </Collapse>
                </Box>
              ))
            : repositoryGroups.flatMap((group) => group.repositories.map(renderRepository))}
        </List>

        <Menu
          anchorEl={repoMenu?.anchorEl ?? null}
          open={Boolean(repoMenu)}
          onClose={() => setRepoMenu(null)}
        >
          <MenuItem onClick={() => repoMenu && openTaskRunner(repoMenu.repository)}>
            <ListItemIcon>
              <TerminalOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Task runner
          </MenuItem>
          <MenuItem onClick={() => repoMenu && openRepositorySettings(repoMenu.repository)}>
            <ListItemIcon>
              <SettingsOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Repository settings
          </MenuItem>
        </Menu>
      </Drawer>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          mt: "64px",
          height: "calc(100vh - 64px)",
          overflow: "hidden",
          bgcolor: "background.default",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            overflow: "auto",
            p: { xs: 2, sm: 3 },
          }}
        >
          <Typography variant="h6" component="h1" sx={{ fontWeight: 600 }}>
            Repository settings
          </Typography>
          <Paper variant="outlined" sx={{ mt: 2, p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Settings for {activeRepository.name} will appear here.
            </Typography>
          </Paper>
        </Box>

        <Paper square variant="outlined" sx={{ flexShrink: 0, borderBottom: 0, borderRadius: 0 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              minHeight: 42,
              px: 1,
            }}
          >
            <IconButton
              size="small"
              aria-label={taskRunnerOpen ? "Collapse task runner" : "Expand task runner"}
              aria-expanded={taskRunnerOpen}
              aria-controls="task-runner-panel"
              onClick={() => setTaskRunnerOpen((open) => !open)}
            >
              {taskRunnerOpen ? <ExpandMoreIcon /> : <ExpandLessIcon />}
            </IconButton>
            <TerminalOutlinedIcon fontSize="small" sx={{ mr: 1 }} />
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Task runner
            </Typography>
          </Box>
          <Collapse in={taskRunnerOpen} timeout="auto">
            <Divider />
            <Box id="task-runner-panel" sx={{ display: "flex", height: 260, minHeight: 0 }}>
              <Box
                sx={{
                  width: 240,
                  flexShrink: 0,
                  p: 2,
                  borderRight: 1,
                  borderColor: "divider",
                }}
              >
                <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Operations
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  Operations for this repository will appear here.
                </Typography>
              </Box>
              <Box sx={{ flexGrow: 1, minWidth: 0, p: 2 }}>
                <Typography variant="overline" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Output
                </Typography>
                <Box
                  sx={{
                    mt: 1,
                    height: "calc(100% - 24px)",
                    overflow: "auto",
                    fontFamily: "monospace",
                    color: "text.secondary",
                  }}
                >
                  Select an operation to view its output.
                </Box>
              </Box>
            </Box>
          </Collapse>
        </Paper>
      </Box>
    </Box>
  );
}

export default App;
