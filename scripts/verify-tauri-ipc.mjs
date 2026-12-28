import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const libRsPath = path.join(rootDir, "src-tauri", "src", "lib.rs")
const apiTsPath = path.join(rootDir, "src", "api.ts")

function extractRegisteredCommands(libRsSource) {
  const handlerMatch = libRsSource.match(/tauri::generate_handler!\s*\[([\s\S]*?)\]/)
  if (!handlerMatch) {
    throw new Error("Could not find tauri::generate_handler![...] in src-tauri/src/lib.rs")
  }

  const commands = new Set()
  for (const rawEntry of handlerMatch[1].split(",")) {
    const entry = rawEntry.replace(/\/\/.*$/gm, "").trim()
    if (!entry) continue
    const commandName = entry.split("::").pop()?.trim()
    if (commandName) commands.add(commandName)
  }
  return commands
}

function extractFrontendInvocations(apiTsSource) {
  const invocations = []
  const lines = apiTsSource.split(/\r?\n/)
  const invokePattern = /\binvoke(?:<[^>]*>)?\(\s*["']([^"']+)["']/g

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    for (const match of line.matchAll(invokePattern)) {
      invocations.push({
        command: match[1],
        line: index + 1,
      })
    }
  }
  return invocations
}

const libRsSource = fs.readFileSync(libRsPath, "utf8")
const apiTsSource = fs.readFileSync(apiTsPath, "utf8")

const registered = extractRegisteredCommands(libRsSource)
const invocations = extractFrontendInvocations(apiTsSource)

if (invocations.length === 0) {
  console.error("No Tauri invoke() calls found in src/api.ts.")
  process.exit(1)
}

const missing = invocations.filter(({ command }) => !registered.has(command))
const invokedSet = new Set(invocations.map(({ command }) => command))
const unusedInApi = [...registered].filter((command) => !invokedSet.has(command))

if (missing.length > 0) {
  console.error("Missing Tauri backend commands referenced in src/api.ts:")
  for (const { command, line } of missing) {
    console.error(`  - src/api.ts:${line} -> "${command}"`)
  }
  process.exit(1)
}

console.log(
  `Verified ${invocations.length} invoke() calls (${invokedSet.size} unique commands) in src/api.ts against src-tauri/src/lib.rs.`,
)
if (unusedInApi.length > 0) {
  console.log(
    `Note: ${unusedInApi.length} registered command(s) not called in src/api.ts: ${unusedInApi.join(", ")}`,
  )
}
