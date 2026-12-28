import { useCallback, useEffect, useState } from "react"
import type { Dispatch, SetStateAction } from "react"
import {
  discoverLocalScripts,
  discoverRepositories,
  inspectRepositoryDetails,
  listLibraryScripts,
  loadCachedRepositories,
  loadWorkbenchConfig,
  mapDiscoveredRepositories,
  mapDiscoveredScripts,
} from "../api"
import { sortContextsByOrder } from "../appLogic"
import type {
  ContextGroup,
  GlobalSettings,
  LibraryScript,
  Operation,
  WorkingContext,
} from "../types"

type UseWorkbenchDiscoveryOptions = {
  contexts: WorkingContext[]
  activeContextId: string
  globalSettings: GlobalSettings
  setContexts: Dispatch<SetStateAction<WorkingContext[]>>
  setActiveContextId: Dispatch<SetStateAction<string>>
  setGroups: Dispatch<SetStateAction<ContextGroup[]>>
  setOperations: Dispatch<SetStateAction<Operation[]>>
  setScripts: Dispatch<SetStateAction<LibraryScript[]>>
  setSelectedScriptId: Dispatch<SetStateAction<string>>
  setGlobalSettings: Dispatch<SetStateAction<GlobalSettings>>
  setTrustPromptContextId: Dispatch<SetStateAction<string>>
  setOpenEditorError: Dispatch<SetStateAction<string | null>>
  reportBackendError: (action: string, error: unknown) => void
}

function mergeDiscoveredOperationsForRepo(
  existingOperations: Operation[],
  repoName: string,
  discoveredOperations: Operation[],
  replaceAllDiscovered = false,
): Operation[] {
  const savedById = new Map(
    existingOperations
      .filter((operation) => operation.source === "discovered")
      .map((operation) => [operation.id, operation]),
  )

  const retained = replaceAllDiscovered
    ? existingOperations.filter((operation) => operation.source !== "discovered")
    : existingOperations.filter(
        (operation) => operation.source !== "discovered" || operation.ownerRepo !== repoName,
      )

  return [
    ...retained,
    ...discoveredOperations.map((operation) => ({
      ...operation,
      hidden: savedById.get(operation.id)?.hidden,
    })),
  ]
}

export function useWorkbenchDiscovery({
  contexts,
  activeContextId,
  globalSettings,
  setContexts,
  setActiveContextId,
  setGroups,
  setOperations,
  setScripts,
  setSelectedScriptId,
  setGlobalSettings,
  setTrustPromptContextId,
  setOpenEditorError,
  reportBackendError,
}: UseWorkbenchDiscoveryOptions) {
  const [refreshingRepositories, setRefreshingRepositories] = useState(false)

  const hydrateContextJit = useCallback(
    (
      context: WorkingContext,
      options?: { forceDetails?: boolean; replaceAllDiscovered?: boolean },
    ) => {
      void discoverLocalScripts(context)
        .then((scripts) => {
          const mapped = mapDiscoveredScripts(scripts)
          setOperations((current) =>
            mergeDiscoveredOperationsForRepo(
              current,
              context.repoName,
              mapped,
              options?.replaceAllDiscovered ?? false,
            ),
          )
        })
        .catch(() => {
          // Non-fatal: repository may not have local scripts or may have moved.
        })

      if (options?.forceDetails || context.repoTypes.length === 0) {
        void inspectRepositoryDetails(context.path)
          .then((details) => {
            setContexts((previous) =>
              previous.map((item) =>
                item.id === context.id
                  ? {
                      ...item,
                      repoTypes: details.repoTypes,
                      fileTypes: details.fileTypes,
                      tags: details.repoTypes.map((repoType) => repoType.toLowerCase()),
                    }
                  : item,
              ),
            )
          })
          .catch(() => {
            // Non-fatal: details can be inspected on next selection or refresh.
          })
      }
    },
    [setContexts, setOperations],
  )

  useEffect(() => {
    let active = true

    const loadWorkbench = async () => {
      setRefreshingRepositories(true)
      try {
        const config = await loadWorkbenchConfig()
        if (!active) return

        setGlobalSettings(config.globalSettings)
        setGroups(config.groups)
        if (config.operations.length > 0) setOperations(config.operations)

        if (config.libraryScripts.length > 0) {
          setScripts(config.libraryScripts)
          setSelectedScriptId(config.libraryScripts[0].id)
        }

        const [libraryScripts, cachedRepositories] = await Promise.all([
          listLibraryScripts(config.globalSettings.scriptLibraryPath),
          loadCachedRepositories(config.globalSettings.discoveryFolders).catch(() => []),
        ])
        if (!active) return

        setScripts(libraryScripts)
        setSelectedScriptId(libraryScripts[0]?.id ?? "")

        let lastActiveId = ""
        try {
          lastActiveId = window.localStorage.getItem("devdock.lastActiveContextId") ?? ""
        } catch {
          lastActiveId = ""
        }

        let initialSelectedId = ""
        if (cachedRepositories.length > 0) {
          const cachedContexts = sortContextsByOrder(
            mapDiscoveredRepositories(
              cachedRepositories,
              config.contextAssignments,
              config.trustedContextIds,
            ),
            config.contextOrder ?? [],
          )
          setContexts(cachedContexts)
          const initialCached =
            cachedContexts.find((context) => context.id === lastActiveId) ?? cachedContexts[0]
          if (initialCached) {
            initialSelectedId = initialCached.id
            setActiveContextId(initialCached.id)
            setTrustPromptContextId(!initialCached.trusted ? initialCached.id : "")
            hydrateContextJit(initialCached)
          }
        }

        const discoveredContexts = sortContextsByOrder(
          mapDiscoveredRepositories(
            await discoverRepositories(config.globalSettings.discoveryFolders),
            config.contextAssignments,
            config.trustedContextIds,
          ),
          config.contextOrder ?? [],
        )
        if (!active) return

        setContexts(discoveredContexts)
        const nextActive =
          discoveredContexts.find(
            (context) => context.id === (initialSelectedId || lastActiveId),
          ) ??
          discoveredContexts.find((context) => context.id === lastActiveId) ??
          discoveredContexts[0]
        setActiveContextId(nextActive?.id ?? "")
        setTrustPromptContextId(nextActive && !nextActive.trusted ? nextActive.id : "")

        if (nextActive && nextActive.id !== initialSelectedId) {
          hydrateContextJit(nextActive)
        }
      } catch (error) {
        if (!active) return
        const details = error instanceof Error ? error.message : String(error)
        setOpenEditorError(`Could not load DevDock configuration: ${details}`)
      } finally {
        if (active) setRefreshingRepositories(false)
      }
    }

    void loadWorkbench()

    return () => {
      active = false
    }
  }, [
    hydrateContextJit,
    setActiveContextId,
    setContexts,
    setGlobalSettings,
    setGroups,
    setOpenEditorError,
    setOperations,
    setScripts,
    setSelectedScriptId,
    setTrustPromptContextId,
  ])

  const refreshRepositories = useCallback(async () => {
    setRefreshingRepositories(true)

    try {
      const contextAssignments = Object.fromEntries(
        contexts
          .filter((context) => context.groupId)
          .map((context) => [context.id, context.groupId]),
      )

      const [discovered, libraryScripts] = await Promise.all([
        discoverRepositories(globalSettings.discoveryFolders),
        listLibraryScripts(globalSettings.scriptLibraryPath),
      ])

      setScripts(libraryScripts)
      setSelectedScriptId((current) =>
        libraryScripts.some((script) => script.id === current)
          ? current
          : (libraryScripts[0]?.id ?? ""),
      )

      const discoveredContexts = sortContextsByOrder(
        mapDiscoveredRepositories(
          discovered,
          contextAssignments,
          contexts.filter((context) => context.trusted).map((context) => context.id),
        ),
        contexts.map((context) => context.id),
      )

      setContexts(discoveredContexts)
      const nextActive =
        discoveredContexts.find((context) => context.id === activeContextId) ??
        discoveredContexts[0]
      setActiveContextId(nextActive?.id ?? "")

      if (nextActive) {
        hydrateContextJit(nextActive, { forceDetails: true, replaceAllDiscovered: true })
      } else {
        setOperations((current) => current.filter((operation) => operation.source !== "discovered"))
      }
    } catch (error) {
      reportBackendError("refresh repository discovery", error)
    } finally {
      setRefreshingRepositories(false)
    }
  }, [
    activeContextId,
    contexts,
    globalSettings.discoveryFolders,
    globalSettings.scriptLibraryPath,
    hydrateContextJit,
    reportBackendError,
    setActiveContextId,
    setContexts,
    setOperations,
    setScripts,
    setSelectedScriptId,
  ])

  return {
    refreshingRepositories,
    hydrateContextJit,
    refreshRepositories,
  }
}
