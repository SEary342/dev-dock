# DevDock

## Project Overview

DevDock is a local-first desktop workbench for organizing and running repeatable developer workflows across Git repositories and worktrees.

The goal is to provide one place to manage development projects, switch between working contexts, and run reusable scripts and commands without having to remember where everything lives or repeatedly configure the same tools.

DevDock is not intended to replace an IDE, terminal, Git client, or Docker management application. It provides a convenient layer that connects these tools and makes common repository-scoped workflows easier to discover and repeat.

### Core Concepts

- **Projects:** Git repositories and worktrees discovered from user-configured project folders. Projects can be organized into groups and selected as the active working context.
- **Script Library:** A centralized collection of reusable scripts stored outside individual repositories. Scripts can be maintained independently and executed against different projects.
- **Operations:** User-facing actions that invoke scripts or commands. An operation can represent a quality check, build, setup task, development command, maintenance task, or other repeatable workflow.
- **Arguments:** Operations can define typed inputs. DevDock generates the corresponding UI controls so users can provide arguments without manually constructing command lines.
- **Dynamic Providers:** Some argument controls can retrieve their choices at runtime. For example, a Docker image selector can list locally available images for a script that accepts an image name.
- **Presets:** Project-specific configurations that make commonly used operations and their arguments easy to reuse.
- **Command Output:** Commands can run through a managed PTY, with output displayed in an embedded xterm.js terminal.
- **Ad Hoc Commands:** Users can also run commands outside their predefined operations when needed.

### Design Goals

1. **Local-first:** DevDock runs on the developer's machine and works with locally available tools and repositories.
2. **Repository-aware:** Operations should run in the appropriate project context, using the correct working directory.
3. **Reusable:** Scripts and operations should be reusable across repositories rather than copied into every project.
4. **Low-friction:** Common tasks should be accessible through the UI without requiring users to remember command syntax.
5. **Non-invasive:** DevDock should not modify target repositories merely by discovering or running operations. Modifying operations must be explicit.
6. **Practical:** Prefer straightforward implementations and existing tools over building unnecessary abstractions or replacing tools that already work well.

### Current Configuration Model

DevDock currently stores its configuration locally at the user level in JSON files. It does not write configuration files into target repositories.

Future functionality may support exporting configurations or storing shared configuration in a repository. Do not assume that repository-level configuration is currently implemented.

Configuration should remain versioned so its structure can evolve without making existing user configurations unusable.

### Technology Stack

- **Desktop application:** Tauri 2.0
- **Frontend:** React, TypeScript, MUI, Vite+
- **Backend:** Rust
- **Terminal rendering:** xterm.js
- **PTY management:** `portable-pty`
- **Python tooling:** uv-managed scripts
- **Target platforms:** macOS and Linux

Windows support is not currently a target.

---

## Architecture and Implementation Guidelines

### General Principles

- Prefer simple, readable, maintainable code.
- Avoid speculative abstractions and unnecessary frameworks.
- Keep responsibilities clear without splitting code into layers or packages without a practical reason.
- Prefer existing, maintained libraries over custom implementations when they solve the problem well.
- Keep the frontend focused on presentation and user interaction.
- Keep operating-system integration, process management, and filesystem access in the Rust backend.
- Avoid duplicating business logic between Rust and TypeScript.
- Do not introduce a backend web server or a separate Python service. Tauri and Rust provide the application backend.
- Preserve existing behavior unless a change explicitly requires it.
- Inspect the existing implementation before proposing substantial rewrites.

### Operations and Scripts

Operations are the user-facing representation of work DevDock can perform. Scripts are the underlying implementation.

Keep these concepts distinct:

- An operation describes what the user can run, its inputs, and how it should be presented.
- A script implements the actual work.
- An argument provider supplies choices for dynamic inputs.
- The execution layer runs the requested command and manages its output and lifecycle.

Do not make every operation conform to an unnecessarily complicated execution framework. Simple commands should remain simple.

Support the needs of different command types:

- One-shot commands that start, complete, and exit.
- Long-running commands that remain active until stopped.
- Commands that produce output suitable for display or further processing.

The execution layer should consistently handle working directory, executable, arguments, environment, output, exit status, duration, cancellation, and process cleanup.

### Docker Management UI

The Docker section is a lightweight local-environment management interface, not a replacement for Docker Desktop. The initial implementation is frontend-only and uses representative mock data kept separate from presentation components.

- Provide a primary-navigation entry and views for containers, Compose projects, images, and container logs.
- Show Docker connection status and summary counts for running containers, stopped containers, and images. Include useful empty, loading, and daemon-unavailable states.
- Make the container list searchable by name or image and filterable by status. Show image, status/uptime, published ports, and Compose project or standalone ownership.
- Selecting a container opens its details, including ID, image and tag, status, ports, created/started timestamps, basic configuration, and compact CPU, memory, network I/O, and block I/O values.
- Include local-UI actions for start, stop, restart, pause/unpause, remove, and logs. Confirm destructive removal.
- Provide a dedicated terminal-style mock log view with timestamps, follow and pause-scrolling controls, search, clear, copy, and a configurable recent-line count. Keep it independent of the command PTY implementation.
- Group Compose containers by project and show running/stopped counts, associated containers, project start/stop/restart actions, and project logs. Distinguish standalone containers.
- Show image repository/tag, ID, size, and creation date. Include mock pull and remove actions; image pull progress can be connected to Docker Engine later.
- Keep all Docker actions local to UI state until Docker Engine integration is explicitly requested. Do not add Docker dependencies, Rust commands, or a new state-management library for the mock UI.

### Script Library

The script library is intentionally centralized outside target repositories.

- Scripts should be reusable against different repository paths.
- Avoid requiring scripts to be copied into individual repositories.
- Keep script-specific dependencies and runtime requirements explicit.
- Prefer passing arguments to scripts over embedding project-specific behavior in the DevDock frontend.
- Do not assume every script uses the same runtime.

Python scripts should use the established uv-based execution approach. Avoid introducing a separate Python service or embedding a Python interpreter into the application.

### Argument Forms and Providers

Operations may define typed arguments that DevDock uses to generate UI controls.

Keep the supported argument types focused and practical. Examples include:

- Text
- Number
- Boolean
- Static selection
- File or directory selection
- Dynamic selection

Dynamic providers should be separate from the UI controls that display their results. For example, Docker image discovery should not be hardcoded into a generic select component.

Do not build a general-purpose form framework unless actual requirements justify it.

### Repository Handling

- Support Git repositories and worktrees.
- Treat each worktree as its own working context.
- Do not assume that a repository's filesystem path is its complete identity; Git worktrees can share a common Git directory.
- Operations must execute using the selected project's working directory unless explicitly configured otherwise.
- Repository discovery should not modify repository contents.
- Be careful when switching active projects so running processes and output remain associated with the correct context.

### Configuration

- User-level JSON configuration is the current source of truth.
- Keep configuration schemas explicit and versioned.
- Avoid silently discarding unknown or unsupported configuration values.
- Handle missing, malformed, and outdated configuration gracefully.
- Keep configuration loading and persistence out of UI components.
- Future repository-level configuration and export functionality should be added without unnecessarily disrupting the existing user-level model.

### Process Execution and Terminal Output

The current terminal implementation uses xterm.js in the frontend and `portable-pty` in the Rust backend.

The terminal is currently an output display for commands launched through DevDock's UI. It is not intended to be a general-purpose interactive terminal.

- Keep process creation and lifecycle management in Rust.
- Stream output to the frontend rather than buffering entire command results in memory.
- Preserve terminal formatting and ANSI output where possible.
- Handle process termination, cancellation, and cleanup.
- Ensure long-running processes can be stopped.
- Clean up managed processes when their owning context or application is closed.
- Keep output associated with the operation and project that produced it.
- Handle terminal resizing correctly.
- Do not add interactive shell input or turn the terminal into a general-purpose shell without an explicit product requirement.

PTY execution is appropriate for commands that expect terminal behavior. Do not assume every command needs a PTY; ordinary process output capture may be more appropriate for commands that produce structured output or are easier to parse without terminal behavior.

### Security and Safety

DevDock executes local commands and scripts, so process execution must be treated as a security-sensitive part of the application.

- Do not expose unrestricted shell execution directly to the frontend.
- Expose application-level commands through Tauri rather than allowing arbitrary frontend process access.
- Validate inputs before passing them to backend operations.
- Prefer executable-plus-argument process spawning over constructing shell command strings.
- Avoid unnecessary shell interpretation and command injection risks.
- Treat scripts discovered from repositories or external locations as executable code, not trusted configuration.
- Do not silently run operations that modify repositories or system state.
- Make potentially destructive or modifying operations explicit to the user.
- Keep Tauri capabilities and permissions as narrow as practical.

---

## Tauri 2.0 Development Guidelines

DevDock is a Tauri 2.0 desktop application. Follow Tauri 2.0 APIs and conventions rather than examples written for Tauri 1.x.

### Application Structure

- Rust is responsible for native functionality, application state, process management, filesystem operations, and operating-system integration.
- React is responsible for the user interface and presentation.
- Use Tauri commands for frontend-to-backend requests.
- Use Tauri events or channels for asynchronous updates and streamed process output.
- Keep Tauri-specific integration at the application boundary where practical.
- Avoid putting application business logic directly inside Tauri command handlers.
- Keep command handlers focused on validating requests, invoking application functionality, and returning results.

### Commands and State

- Use `#[tauri::command]` for backend functionality exposed to the frontend.
- Register commands through the application's Tauri builder and `invoke_handler`.
- Use `invoke` from `@tauri-apps/api/core` for frontend command invocation.
- Define clear request and response structures for commands.
- Use serializable Rust types for data crossing the frontend/backend boundary.
- Prefer explicit error types and useful error messages over generic string errors.
- Manage shared backend state through Tauri's state management where appropriate.
- Avoid global mutable state when application-managed state provides a clearer ownership model.
- Do not expose internal Rust implementation details unnecessarily through the frontend API.

### Events and Streaming

Use Tauri events or channels when the backend needs to communicate asynchronous updates to the frontend.

Examples include:

- Process output
- Process completion
- Process errors
- Long-running operation status
- Dynamic provider results when an asynchronous event-based approach is appropriate

For process output, ensure that events can be associated with the correct process or operation. Do not rely on a single global output stream when multiple operations may run concurrently.

Clean up frontend event listeners when components unmount or no longer need them.

### Plugins and Permissions

Tauri 2.0 uses capabilities and permissions to control which application windows can access particular commands and plugin functionality.

- Configure capabilities explicitly.
- Grant only the permissions the application actually needs.
- Review plugin permissions when adding or changing a Tauri plugin.
- Do not assume Tauri 1.x `allowlist` configuration applies to Tauri 2.0.
- Avoid granting broad filesystem, shell, or process permissions for convenience.
- Prefer backend-controlled access to sensitive functionality.

If adding a Tauri plugin, verify that it supports Tauri 2.0 and follow its current installation and permission documentation.

### Filesystem and Operating-System Integration

Filesystem and process access should generally remain in Rust.

- Use Rust filesystem APIs for backend-owned configuration and application data.
- Respect operating-system conventions for application configuration and data directories.
- Do not hardcode user home paths.
- Be explicit about which paths are application-owned and which belong to target repositories.
- Do not write to target repositories unless the requested operation explicitly requires it.

DevDock targets macOS and Linux. Be mindful of differences in shell environments, executable lookup, file permissions, and process behavior between these platforms.

### Process Management

Process management is a core part of DevDock, not a frontend responsibility.

- Spawn and manage child processes from Rust.
- Keep process identifiers and lifecycle state in the backend.
- Associate each running process with its operation and project context.
- Support cancellation and termination.
- Avoid orphaned processes when windows close or the application exits.
- Do not assume that killing a parent process automatically cleans up all child processes.
- Be mindful of process groups and platform-specific termination behavior.
- Do not assume the environment available to a GUI-launched application is identical to an interactive login shell.

The existing PTY implementation uses `portable-pty`. Preserve that implementation unless there is a concrete technical reason to change it.

### Tauri Documentation

Use the current Tauri 2.0 documentation when working with native APIs, plugins, permissions, configuration, or platform-specific functionality.

Documentation: https://v2.tauri.app/

Do not copy Tauri 1.x examples without verifying their Tauri 2.0 equivalents.

---

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

---

## Working on DevDock

When making changes:

1. Read the relevant existing implementation before editing.
2. Understand how the frontend, Rust backend, and configuration currently interact.
3. Prefer focused changes over broad rewrites.
4. Preserve existing behavior unless the task explicitly calls for changing it.
5. Avoid adding dependencies without a clear benefit.
6. Do not invent future functionality and treat it as if it already exists.
7. Do not add abstractions solely to make the architecture look more sophisticated.
8. Explain meaningful architectural changes and their trade-offs.
9. Verify changes with the relevant project tooling.

The objective is a maintainable application that solves real developer workflow problems. Favor working, understandable functionality over speculative features or unnecessary architectural complexity.
