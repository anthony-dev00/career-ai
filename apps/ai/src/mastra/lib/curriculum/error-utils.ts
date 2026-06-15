// Re-exported from the shared error utilities. Imported here for backward compatibility.
export {
  extractErrorMessage,
  isTransientDatabaseError,
  isTransientFilesystemError,
  isTransientNetworkError,
  isTransientOpenAIError,
  classifyError,
  retryWithBackoff,
  type RetryOptions,
} from "../shared/error-utils";
