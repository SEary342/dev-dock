import { useCallback } from "react"
import type { Dispatch, SetStateAction } from "react"
import {
  registerOperation as registerOperationApi,
  removeOperation as removeOperationApi,
  validateOperation,
} from "../api"
import {
  removeOperation as removeOperationInList,
  toggleOperationHidden,
} from "../appLogic"
import type { Operation } from "../types"

type UseOperationActionsOptions = {
  activeContextPath: string
  operations: Operation[]
  setOperations: Dispatch<SetStateAction<Operation[]>>
  reportBackendError: (action: string, error: unknown) => void
}

export function useOperationActions({
  activeContextPath,
  operations,
  setOperations,
  reportBackendError,
}: UseOperationActionsOptions) {
  const handleRegisterOperation = useCallback(
    (operation: Operation) => {
      void validateOperation(operation, activeContextPath)
        .then(() => registerOperationApi(operation))
        .then(() => setOperations((previous) => [operation, ...previous]))
        .catch((error: unknown) => reportBackendError("register operation", error))
    },
    [activeContextPath, reportBackendError, setOperations],
  )

  const handleRemoveOperation = useCallback(
    (operationId: string) => {
      void removeOperationApi(operationId)
        .then(() => setOperations((previous) => removeOperationInList(previous, operationId)))
        .catch((error: unknown) => reportBackendError("remove operation", error))
    },
    [reportBackendError, setOperations],
  )

  const handleToggleOperationHidden = useCallback(
    (operationId: string) => {
      const operation = operations.find((item) => item.id === operationId)
      if (!operation) return
      const updated = toggleOperationHidden([operation], operationId)[0]
      void registerOperationApi(updated)
        .then(() => setOperations((previous) => toggleOperationHidden(previous, operationId)))
        .catch((error: unknown) => reportBackendError("update operation", error))
    },
    [operations, reportBackendError, setOperations],
  )

  const handleUpdateOperation = useCallback(
    (operation: Operation) => {
      void validateOperation(operation, activeContextPath)
        .then(() => registerOperationApi(operation))
        .then(() =>
          setOperations((previous) =>
            previous.map((existing) => (existing.id === operation.id ? operation : existing)),
          ),
        )
        .catch((error: unknown) => reportBackendError("update operation", error))
    },
    [activeContextPath, reportBackendError, setOperations],
  )

  return {
    handleRegisterOperation,
    handleRemoveOperation,
    handleToggleOperationHidden,
    handleUpdateOperation,
  }
}
