<p align="center">
  <img src="./devdock-logo.png" alt="DevDock" width="220">
</p>

<h1 align="center">DevDock</h1>

<p align="center">
  A local-first desktop workbench for organizing repositories, worktrees, scripts, and repeatable developer workflows.
</p>

## Overview

DevDock brings repository-aware operations into one place. It is designed to help developers switch contexts, discover reusable scripts, configure operation arguments, run workflows, and inspect terminal output without copying scripts into every repository.

DevDock is not intended to replace an IDE, terminal, Git client, or Docker Desktop. It provides a lightweight layer around the tools and workflows developers already use.

## Features

- **Project and worktree navigation** — organize Git repositories and worktrees into groups and switch between working contexts.
- **Script Library** — manage reusable scripts outside target repositories and bind them to operations.
- **Operations** — run one-shot or long-running workflows with typed text, number, boolean, selection, path, and dynamic arguments.
- **Presets** — save commonly used argument combinations for an operation.
- **Check pipelines** — arrange operations into ordered stages with parallel execution within each stage.
- **Managed terminal output** — associate command output with its operation and project context.
- **Ad hoc commands** — run commands, Python snippets, or shell snippets in the active project context.
- **Docker workspace** — browse mock containers, Compose projects, images, and logs in a dedicated UI.
- **App settings** — configure discovery folders, script library paths, runtime executables, and PTY behavior.

## Current Status

DevDock is an early desktop prototype.

- Repository/worktree, operation, script, pipeline, settings, and terminal views are implemented in the React frontend.
- Application state is currently held in the frontend and seeded from local mock data.
- Docker actions and process execution in the UI currently use local mock behavior.
- The Tauri backend currently exposes the native “Open in VS Code” command.
- Configuration and process management are intended to move into the Rust backend as the application matures.

## Technology

- [Tauri 2](https://v2.tauri.app/) desktop application
- [React](https://react.dev/) and [TypeScript](https://www.typescriptlang.org/)
- [MUI](https://mui.com/) components
- [Vite+](https://viteplus.dev/) for development, builds, linting, formatting, and tests
- [Rust](https://www.rust-lang.org/) backend
- [xterm.js](https://xtermjs.org/) terminal rendering
- [uv](https://docs.astral.sh/uv/) for Python scripts

## Requirements

DevDock currently targets macOS and Linux.

- Node.js 26
- [Vite+](https://viteplus.dev/) (`vp`)
- Rust and Cargo
- Tauri 2 system dependencies for your platform
- `uv` for Python-based scripts
- VS Code, if you want to use the native “Open in VS Code” action

## Development

Install the frontend dependencies:

```bash
vp install
```

Start the Tauri development application:

```bash
npm run tauri dev
```

The frontend can also be run independently:

```bash
npm run dev
```

## Validation

Run the frontend checks:

```bash
vp check
```

Run the test suite:

```bash
vp test
```

Create a production build:

```bash
npm run build
```

## Project Structure

```text
src/
├── components/       React views and reusable UI components
├── assets/           Images and application branding
├── App.tsx           Application state and workflow orchestration
├── appLogic.ts       Pure application-state transformations
├── config.ts         Static frontend configuration
├── types.ts          Shared frontend domain types
└── workbenchData.ts  Initial/mock application data

src-tauri/
├── src/lib.rs        Tauri application entry point and command registration
└── src/vscode.rs     Native VS Code integration
```

## Configuration Philosophy

DevDock keeps configuration user-level and versioned. It does not write configuration into target repositories.

The intended model is:

- repository discovery and operations remain repository-aware;
- scripts are reusable from a centralized library;
- operation arguments are passed to scripts instead of embedded in the frontend;
- potentially modifying operations are explicit and require confirmation;
- native filesystem, process, and operating-system integration remain in Rust.

## Contributing

1. Keep frontend components focused on presentation and interaction.
2. Keep filesystem and process integration in the Rust backend.
3. Prefer existing libraries and straightforward implementations.
4. Preserve local-first behavior and do not modify target repositories during discovery.
5. Run `vp check` and `vp test` before submitting changes.
