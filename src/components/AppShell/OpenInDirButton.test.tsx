import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import { getLabel } from "./OpenInDirButton"

function mockNavigator(value: unknown) {
  vi.stubGlobal("navigator", value)
}

afterEach(() => {
  vi.unstubAllGlobals()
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

  it("reads from getDesktopOS() when no argument is passed", () => {
    mockNavigator({ userAgentData: { platform: "macOS" }, userAgent: "" })

    expect(getLabel()).toBe("Reveal in Finder")
  })
})
