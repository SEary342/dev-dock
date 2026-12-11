import { createTheme } from "@mui/material/styles"

const theme = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: "#3b82f6",
      light: "#60a5fa",
      dark: "#2563eb",
    },
    info: {
      main: "#38bdf8",
    },
    success: {
      main: "#22c55e",
    },
    warning: {
      main: "#f59e0b",
    },
    error: {
      main: "#ef4444",
    },
    background: {
      default: "#0c1017",
      paper: "#121821",
    },
    divider: "rgba(148, 163, 184, 0.14)",
    text: {
      primary: "#e6edf3",
      secondary: "#8b949e",
    },
  },
  shape: {
    borderRadius: 6,
  },
  typography: {
    fontFamily: "Roboto, -apple-system, BlinkMacSystemFont, Arial, sans-serif",
    fontSize: 13,
    h6: {
      fontSize: "1rem",
      fontWeight: 600,
    },
    subtitle1: {
      fontSize: "0.9375rem",
      fontWeight: 600,
    },
    subtitle2: {
      fontSize: "0.8125rem",
      fontWeight: 600,
    },
    body1: {
      fontSize: "0.875rem",
    },
    body2: {
      fontSize: "0.8125rem",
    },
    caption: {
      fontSize: "0.75rem",
    },
    overline: {
      fontSize: "0.6875rem",
      fontWeight: 600,
      letterSpacing: "0.06em",
      lineHeight: 1.5,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        "html, body, #root": {
          height: "100%",
          overflow: "hidden",
        },
        "::-webkit-scrollbar": {
          width: 8,
          height: 8,
        },
        "::-webkit-scrollbar-thumb": {
          backgroundColor: "rgba(148, 163, 184, 0.22)",
          borderRadius: 4,
        },
        "::-webkit-scrollbar-thumb:hover": {
          backgroundColor: "rgba(148, 163, 184, 0.36)",
        },
      },
    },
    MuiButton: {
      defaultProps: {
        size: "small",
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 500,
        },
      },
    },
    MuiChip: {
      defaultProps: {
        size: "small",
      },
      styleOverrides: {
        sizeSmall: {
          height: 20,
          fontSize: "0.7rem",
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 6,
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: "none",
          minHeight: 36,
          padding: "6px 12px",
          fontSize: "0.8125rem",
          fontWeight: 500,
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: {
          minHeight: 36,
        },
      },
    },
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
    },
  },
})

export default theme
