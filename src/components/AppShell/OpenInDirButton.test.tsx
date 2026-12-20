import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import OpenInDirButton, { getLabel } from "./OpenInDirButton"

const invokeMock = vi.hoisted(() => vi.fn())
const getDesktopOSMock = vi.hoisted(() =>
  vi.fn<() => "macOS" | "Windows" | "Linux" | "Unknown">(() => "Linux"),
)

vi.mock("@tauri-apps/api/core", () => ({
  invoke: invokeMock,
}))

vi.mock("./utils", () => ({
  getDesktopOS: getDesktopOSMock,
}))

beforeEach(() => {
  invokeMock.mockReset()
  getDesktopOSMock.mockReset()
  getDesktopOSMock.mockReturnValue("Linux")
})

afterEach(() => {
  cleanup()
})

describe("getLabel", () => {
  it.each([
    ["macOS", "Reveal in Finder"],
    ["Windows", "Open Folder"],
    ["Linux", "Open Directory"],
    ["Unknown", "Open Directory"],
  ] as const)("returns %j for %s", (os, expectedLabel) => {
    expect(getLabel(os)).toBe(expectedLabel)
  })
})

describe("OpenInDirButton", () => {
  it("renders the OS-specific label when dense is false", () => {
    getDesktopOSMock.mockReturnValue("macOS")

    render(<OpenInDirButton targetPath="~/.config/devdock/scripts" />)

    const button = screen.getByRole("button", { name: "Reveal in Finder" })
    expect(button.textContent).toContain("Reveal in Finder")
  })

  it("renders icon-only with accessible label when dense is true", () => {
    getDesktopOSMock.mockReturnValue("Windows")

    render(<OpenInDirButton targetPath="~/.config/devdock/scripts" dense />)

    const button = screen.getByRole("button", { name: "Open Folder" })
    expect(button.textContent).not.toContain("Open Folder")
  })

  it("invokes reveal_in_file_manager with default createIfMissing true", async () => {
    invokeMock.mockResolvedValue(undefined)

    render(<OpenInDirButton targetPath="~/.config/devdock/scripts" />)
    fireEvent.click(screen.getByRole("button", { name: "Open Directory" }))

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith("reveal_in_file_manager", {
        path: "~/.config/devdock/scripts",
        createIfMissing: true,
      })
    })
  })

  it("forwards createIfMissing false when specified", async () => {
    invokeMock.mockResolvedValue(undefined)

    render(<OpenInDirButton targetPath="/tmp/existing" createIfMissing={false} />)
    fireEvent.click(screen.getByRole("button", { name: "Open Directory" }))

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith("reveal_in_file_manager", {
        path: "/tmp/existing",
        createIfMissing: false,
      })
    })
  })

  it("calls onError with Error.message or stringified rejection", async () => {
    const onError = vi.fn()
    invokeMock.mockRejectedValueOnce(new Error("Permission denied"))
    invokeMock.mockRejectedValueOnce("Path does not exist")

    render(<OpenInDirButton targetPath="/root/locked" onError={onError} />)
    const button = screen.getByRole("button", { name: "Open Directory" })

    fireEvent.click(button)
    await waitFor(() => expect(onError).toHaveBeenCalledWith("Permission denied"))

    fireEvent.click(button)
    await waitFor(() => expect(onError).toHaveBeenCalledWith("Path does not exist"))
  })

  it("swallows rejections cleanly when onError is omitted", async () => {
    invokeMock.mockRejectedValue(new Error("Boom"))

    render(<OpenInDirButton targetPath="/missing" />)
    fireEvent.click(screen.getByRole("button", { name: "Open Directory" }))

    await waitFor(() => expect(invokeMock).toHaveBeenCalledTimes(1))
  })
})
