export type DesktopOS = "macOS" | "Windows" | "Linux" | "Unknown"

type NavigatorWithUserAgentData = Navigator & {
  userAgentData?: {
    platform?: string
  }
}

export function getDesktopOS(): DesktopOS {
  if (typeof navigator === "undefined") {
    return "Unknown"
  }

  // 1. Modern approach (Chromium browsers)
  const platform = (navigator as NavigatorWithUserAgentData).userAgentData?.platform
  if (platform) {
    if (/mac/i.test(platform)) return "macOS"
    if (/win/i.test(platform)) return "Windows"
    if (/linux/i.test(platform)) return "Linux"
  }

  // 2. Fallback for Safari, Firefox, and older browsers
  const ua = navigator.userAgent
  if (/Windows/i.test(ua)) return "Windows"
  if (/Mac/i.test(ua)) return "macOS"
  if (/Linux/i.test(ua)) return "Linux"

  return "Unknown"
}

export function getOpenInDirLabel(os: DesktopOS = getDesktopOS(), multiple = false): string {
  switch (os) {
    case "macOS":
      return multiple ? "Reveal all in Finder" : "Reveal in Finder"
    case "Windows":
      return multiple ? "Open all folders" : "Open Folder"
    case "Linux":
    case "Unknown":
    default:
      return multiple ? "Open all directories" : "Open Directory"
  }
}
