import { describe, expect, it } from "vite-plus/test"
import {
  getCanonicalRepositoryId,
  moveContextToPosition,
  reorderListById,
  sortContextsByOrder,
} from "./appLogic"
import type { WorkingContext } from "./types"

const makeContext = (id: string, groupId = ""): WorkingContext => ({
  id,
  repoName: id,
  label: id,
  branch: "main",
  path: id,
  commonGitDir: `${id}/.git`,
  isWorktree: false,
  repoTypes: [],
  fileTypes: {},
  groupId,
  tags: [],
  trusted: true,
})

describe("reorderListById", () => {
  it("moves an item before or after a target", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }]

    expect(reorderListById(items, "c", "a", "before").map((item) => item.id)).toEqual([
      "c",
      "a",
      "b",
    ])
    expect(reorderListById(items, "a", "b", "after").map((item) => item.id)).toEqual([
      "b",
      "a",
      "c",
    ])
  })

  it("returns the original array when IDs match or are missing", () => {
    const items = [{ id: "a" }, { id: "b" }]

    expect(reorderListById(items, "a", "a", "before")).toBe(items)
    expect(reorderListById(items, "missing", "a", "before")).toBe(items)
  })
})

describe("sortContextsByOrder", () => {
  it("sorts known contexts by saved order and keeps new ones after them", () => {
    const contexts = [makeContext("a"), makeContext("b"), makeContext("c"), makeContext("d")]

    const sorted = sortContextsByOrder(contexts, ["c", "a"])

    expect(sorted.map((context) => context.id)).toEqual(["c", "a", "b", "d"])
  })
})

describe("moveContextToPosition", () => {
  it("reorders a context and updates its group when dropped into another group", () => {
    const contexts = [makeContext("a", "g1"), makeContext("b", "g2"), makeContext("c", "g2")]

    const updated = moveContextToPosition(contexts, "a", "c", "before", "g2")

    expect(updated.map((context) => `${context.id}:${context.groupId}`)).toEqual([
      "b:g2",
      "a:g2",
      "c:g2",
    ])
  })
})

describe("getCanonicalRepositoryId", () => {
  it("uses commonGitDir across worktrees and falls back to path", () => {
    expect(
      getCanonicalRepositoryId({
        commonGitDir: "/repos/app/.git",
        path: "/repos/app-worktree",
      }),
    ).toBe("/repos/app/.git")

    expect(
      getCanonicalRepositoryId({
        commonGitDir: "",
        path: "/repos/app",
      }),
    ).toBe("/repos/app")
  })
})
