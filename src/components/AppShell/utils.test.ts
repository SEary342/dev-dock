import { afterEach, describe, expect, it, vi } from "vite-plus/test"
import { getDesktopOS, getOpenInDirLabel } from "./utils"

function mockNavigator(value: unknown) {
  vi.stubGlobal("navigator", value)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("getDesktopOS", () => {
  it("prefers userAgentData.platform over userAgent", () => {
    mockNavigator({
      userAgentData: { platform: "Windows" },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    })

    expect(getDesktopOS()).toBe("Windows")
  })

  it.each([
    ["macOS", "macOS"],
    ["MacIntel", "macOS"],
    ["Windows", "Windows"],
    ["Win32", "Windows"],
    ["Linux", "Linux"],
  ])("maps userAgentData.platform %j to %j", (platform, expected) => {
    mockNavigator({
      userAgentData: { platform },
      userAgent: "",
    })

    expect(getDesktopOS()).toBe(expected)
  })

  it.each([
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", "macOS"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", "Windows"],
    ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36", "Linux"],
    ["Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:109.0) Gecko/20100101 Firefox/119.0", "Linux"],
  ])("falls back to userAgent for %s", (userAgent, expected) => {
    mockNavigator({ userAgent })

    expect(getDesktopOS()).toBe(expected)
  })

  it("falls back to userAgent when userAgentData.platform is empty", () => {
    mockNavigator({
      userAgentData: { platform: "" },
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
    })

    expect(getDesktopOS()).toBe("macOS")
  })

  it("returns Unknown for unrecognized or missing navigator", () => {
    mockNavigator({ userAgent: "CustomBot/1.0" })
    expect(getDesktopOS()).toBe("Unknown")

    mockNavigator(undefined)
    expect(getDesktopOS()).toBe("Unknown")
  })
})

describe("getOpenInDirLabel", () => {
  it.each([
    ["macOS", false, "Reveal in Finder"],
    ["macOS", true, "Reveal all in Finder"],
    ["Windows", false, "Open Folder"],
    ["Windows", true, "Open all folders"],
    ["Linux", false, "Open Directory"],
    ["Linux", true, "Open all directories"],
    ["Unknown", false, "Open Directory"],
    ["Unknown", true, "Open all directories"],
  ] as const)("returns %j for %s (multiple=%s)", (os, multiple, expectedLabel) => {
    expect(getOpenInDirLabel(os, multiple)).toBe(expectedLabel)
  })
})
