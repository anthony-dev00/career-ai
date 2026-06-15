/**
 * CV Analysis Utilities
 *
 * Utility functions for data processing, validation, and helper functions
 * for CV analysis functionality.
 */

import {
  AnalysisStatus,
  CVAnalysisSessionWithData,
  CVAnalysisResponse,
  CVAPIError,
  FileUploadOptions,
} from "../../types/cv";
import { FILE_CONSTRAINTS, ERROR_MESSAGES } from "./constants";

// ===== FILE VALIDATION =====

/**
 * Validates if a file meets the requirements for CV upload
 */
export const validateFile = (
  file: File,
  options: FileUploadOptions = { maxSize: null, allowedTypes: null }
): { valid: boolean; error?: string } => {
  const maxSize = options.maxSize || FILE_CONSTRAINTS.MAX_SIZE;
  const allowedTypes = options.allowedTypes || FILE_CONSTRAINTS.ALLOWED_TYPES;

  // Check file size
  if (file.size > maxSize) {
    return {
      valid: false,
      error: ERROR_MESSAGES.FILE_TOO_LARGE,
    };
  }

  // Check file type
  if (!(allowedTypes as readonly string[]).includes(file.type)) {
    return {
      valid: false,
      error: ERROR_MESSAGES.INVALID_FILE_TYPE,
    };
  }

  // Check file extension as backup
  const fileExtension = "." + file.name.split(".").pop()?.toLowerCase();
  if (
    fileExtension &&
    !(FILE_CONSTRAINTS.ALLOWED_EXTENSIONS as readonly string[]).includes(
      fileExtension
    )
  ) {
    return {
      valid: false,
      error: ERROR_MESSAGES.INVALID_FILE_TYPE,
    };
  }

  return { valid: true };
};

// ===== ANALYSIS STATUS UTILITIES =====

/**
 * Checks if analysis is in a final state
 */
export const isAnalysisComplete = (status: AnalysisStatus): boolean => {
  return status === "completed" || status === "error";
};

/**
 * Checks if analysis is actively running
 */
export const isAnalysisActive = (status: AnalysisStatus): boolean => {
  return status === "processing";
};

// ===== FORMATTING UTILITIES =====

/**
 * Formats file size in bytes to human-readable format
 */
export const formatFileSize = (bytes: number): string => {
  const sizes = ["Bytes", "KB", "MB", "GB"];
  if (bytes === 0) return "0 Bytes";

  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return Math.round((bytes / Math.pow(1024, i)) * 100) / 100 + " " + sizes[i];
};

// ===== ERROR UTILITIES =====

/**
 * Creates a standardized CV API error
 */
export const createCVAPIError = (
  status: number,
  message: string,
  data?: Record<string, unknown>
): CVAPIError => {
  return new CVAPIError(status, message, data);
};

/**
 * Extracts error message from various error types
 */
export const extractErrorMessage = (error: unknown): string => {
  if (error instanceof CVAPIError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return ERROR_MESSAGES.UNKNOWN;
};

/**
 * Determines if an error should trigger a retry
 */
export const shouldRetry = (error: CVAPIError): boolean => {
  // Retry on server errors (5xx) and specific client errors
  return error.status >= 500 || [401, 408, 429].includes(error.status);
};

// ===== VALIDATION UTILITIES =====

/**
 * Type guard to check if data is a valid CV analysis response
 */
export const isCVAnalysisResponse = (
  data: unknown
): data is CVAnalysisResponse => {
  if (!data || typeof data !== "object") {
    return false;
  }

  const candidate = data as Partial<CVAnalysisResponse>;

  return (
    typeof candidate === "object" &&
    typeof candidate.cv_data === "object" &&
    typeof candidate.analysis === "object"
  );
};

/**
 * Validates that a session belongs to the current user (client-side check)
 */
export const validateSessionOwnership = (
  session: CVAnalysisSessionWithData,
  expectedUserId?: string
): boolean => {
  // This is just a client-side validation - the server should always validate properly
  if (!expectedUserId) return true; // Can't validate without user ID

  // For now, we trust the server has already validated ownership
  // This function exists for future client-side validation needs
  return true;
};

// ===== MISC UTILITIES =====

/**
 * Creates a delay promise for retry logic
 */
export const delay = (ms: number): Promise<void> => {
  return new Promise((resolve) => setTimeout(resolve, ms));
};
