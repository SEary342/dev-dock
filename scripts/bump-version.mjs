import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/

function nextVersion(current, arg) {
  const match = SEMVER_PATTERN.exec(current)
  if (!match) {
    throw new Error(`Current package.json version "${current}" is not valid x.y.z semver.`)
  }

  let [, major, minor, patch] = match.map(Number)
  if (!arg || arg === "patch") {
    patch += 1
    return `${major}.${minor}.${patch}`
  }
  if (arg === "minor") {
    minor += 1
    return `${major}.${minor}.0`
  }
  if (arg === "major") {
    major += 1
    return `${major}.0.0`
  }
  if (SEMVER_PATTERN.test(arg)) {
    return arg
  }

  throw new Error(
    `Invalid version argument "${arg}". Use "patch", "minor", "major", or an explicit x.y.z version.`,
  )
}

function updateJsonVersion(filePath, version, extraUpdater) {
  const raw = fs.readFileSync(filePath, "utf8")
  const data = JSON.parse(raw)
  data.version = version
  if (extraUpdater) extraUpdater(data)
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`)
}

function updateCargoTomlVersion(filePath, version) {
  const raw = fs.readFileSync(filePath, "utf8")
  const updated = raw.replace(
    /(\[package\][\s\S]*?^version\s*=\s*")([^"]+)(")/m,
    `$1${version}$3`,
  )
  if (updated === raw) {
    throw new Error(`Could not find [package] version in ${filePath}`)
  }
  fs.writeFileSync(filePath, updated)
}

function updateCargoLockVersion(filePath, packageName, version) {
  if (!fs.existsSync(filePath)) return false
  const raw = fs.readFileSync(filePath, "utf8")
  const pattern = new RegExp(
    `(\\[\\[package\\]\\]\\r?\\nname = "${packageName}"\\r?\\nversion = ")([^"]+)(")`,
  )
  const updated = raw.replace(pattern, `$1${version}$3`)
  if (updated === raw) return false
  fs.writeFileSync(filePath, updated)
  return true
}

const packageJsonPath = path.join(rootDir, "package.json")
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"))
const currentVersion = packageJson.version
const targetVersion = nextVersion(currentVersion, process.argv[2])

updateJsonVersion(packageJsonPath, targetVersion)

const packageLockPath = path.join(rootDir, "package-lock.json")
if (fs.existsSync(packageLockPath)) {
  updateJsonVersion(packageLockPath, targetVersion, (lock) => {
    if (lock.packages?.[""]) {
      lock.packages[""].version = targetVersion
    }
  })
}

const tauriConfPath = path.join(rootDir, "src-tauri", "tauri.conf.json")
updateJsonVersion(tauriConfPath, targetVersion)

const cargoTomlPath = path.join(rootDir, "src-tauri", "Cargo.toml")
updateCargoTomlVersion(cargoTomlPath, targetVersion)

const cargoLockPath = path.join(rootDir, "src-tauri", "Cargo.lock")
updateCargoLockVersion(cargoLockPath, "dev-dock", targetVersion)

console.log(`Bumped DevDock version: ${currentVersion} -> ${targetVersion}`)
