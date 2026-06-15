/**
 * scripts/docs/outline-client.js
 * Thin API wrapper around required Outline RPC endpoints.
 */

const { RETRY_LIMIT } = require("./constants");
const { sleep } = require("./utils");

/**
 * API error raised by Outline endpoint calls.
 */
class OutlineApiError extends Error {
  /**
   * @param {number} status
   * @param {string} method
   * @param {unknown} payload
   * @param {string} message
   * @param {unknown} responseBody
   */
  constructor(status, method, payload, message, responseBody) {
    super(`[${status}] ${method}: ${message}`);
    this.name = "OutlineApiError";
    this.status = status;
    this.method = method;
    this.payload = payload;
    this.responseBody = responseBody;
    this.details = responseBody;
  }
}

/**
 * Outline API client used by the docs uploader.
 */
class OutlineClient {
  /**
   * @param {import("./types").RuntimeConfig} options
   */
  constructor({ apiKey, appUrl, verbose }) {
    this.apiKey = apiKey;
    this.appUrl = appUrl;
    this.verbose = verbose;
  }

  /**
   * Best-effort extraction of the user-facing error message from body.
   *
   * @param {unknown} responseBody
   * @returns {string}
   */
  extractErrorMessage(responseBody) {
    if (!responseBody || typeof responseBody !== "object") {
      return "Request failed with unknown error payload";
    }

    if (typeof responseBody.error === "string") {
      return responseBody.error;
    }

    if (typeof responseBody.message === "string") {
      return responseBody.message;
    }

    if (Array.isArray(responseBody.errors)) {
      const details = responseBody.errors
        .map((errorItem) => {
          if (typeof errorItem === "string") {
            return errorItem;
          }

          if (errorItem && typeof errorItem === "object") {
            const maybeMessage =
              typeof errorItem.message === "string" ? errorItem.message : null;
            const maybePath =
              typeof errorItem.path === "string" ? ` at ${errorItem.path}` : "";
            return `${maybeMessage || "Validation error"}${maybePath}`;
          }

          return null;
        })
        .filter(Boolean)
        .join("; ");

      if (details) {
        return details;
      }
    }

    return `Request failed with status ${responseBody.status || "unknown"}`;
  }

  /**
   * Send a POST request to Outline.
   *
   * @param {string} method
   * @param {Record<string, unknown>} payload
   * @returns {Promise<Record<string, unknown>>}
   */
  async request(method, payload) {
    const endpoint = `${this.appUrl}/api/${method}`;
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${this.apiKey}`,
    };

    let attempt = 0;
    let delayMs = 500;

    while (attempt < RETRY_LIMIT) {
      attempt += 1;

      if (this.verbose) {
        console.log(`[request] ${method} attempt=${attempt}`);
      }

      let response;

      try {
        response = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });
      } catch (error) {
        throw new OutlineApiError(
          0,
          method,
          payload,
          `Network request failed: ${String(error?.message || error)}`,
        );
      }

      const rawText = await response.text();
      let body;

      try {
        body = rawText ? JSON.parse(rawText) : {};
      } catch {
        body = { text: rawText };
      }

      const retryHeader = response.headers.get("retry-after");
      const retryAfter = Number.parseInt(retryHeader, 10);

      if (response.status === 429 && attempt < RETRY_LIMIT) {
        const waitFor =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : delayMs;
        await sleep(waitFor);
        delayMs = Math.min(delayMs * 2, 8000);
        continue;
      }

      if (!response.ok) {
        const errorMessage = this.extractErrorMessage(body);
        throw new OutlineApiError(
          response.status,
          method,
          payload,
          errorMessage,
          body,
        );
      }

      if (typeof body !== "object" || body === null) {
        return body;
      }

      if (body.ok === false) {
        const errorMessage = this.extractErrorMessage(body);
        throw new OutlineApiError(
          response.status || 400,
          method,
          payload,
          errorMessage || "API returned ok=false",
          body,
        );
      }

      return body;
    }

    throw new OutlineApiError(
      429,
      method,
      payload,
      "Rate limit exceeded after retries",
    );
  }

  /**
   * List collections.
   *
   * @returns {Promise<import("./types").RemoteDocNode[] | Record<string, unknown>[]>}
   */
  async listCollections() {
    const attempts = [
      { limit: 200, offset: 0, sort: "updatedAt", direction: "DESC" },
      { limit: 100, offset: 0, sort: "updatedAt", direction: "DESC" },
      { limit: 25, offset: 0, sort: "updatedAt", direction: "DESC" },
      { limit: 25, offset: 0, query: "" },
      { limit: 25, offset: 0 },
      {},
    ];

    let lastError;

    for (const payload of attempts) {
      try {
        const response = await this.request("collections.list", payload);
        return response.data || [];
      } catch (error) {
        if (
          error instanceof OutlineApiError &&
          error.status === 400 &&
          typeof error.message === "string" &&
          error.message.includes("invalid_request")
        ) {
          lastError = error;
          if (this.verbose) {
            console.log(
              `[debug] collections.list payload rejected: ${JSON.stringify(payload)}`,
            );
          }
          continue;
        }

        throw error;
      }
    }

    if (lastError) {
      throw lastError;
    }

    throw new Error("Failed to list collections with all fallback payloads");
  }

  /**
   * Create a collection.
   *
   * @param {string} name
   * @returns {Promise<{ data: { id: string } } | Record<string, unknown>>}
   */
  async createCollection(name) {
    return this.request("collections.create", {
      name,
      sharing: false,
      color: "#0080ff",
    });
  }

  /**
   * Return a collection document tree.
   *
   * @param {string} collectionId
   * @returns {Promise<Record<string, unknown>>}
   */
  async listCollectionDocuments(collectionId) {
    return this.request("collections.documents", {
      id: collectionId,
    });
  }

  /**
   * Raw list documents API call.
   *
   * @param {Record<string, unknown>} body
   * @returns {Promise<Record<string, unknown>>}
   */
  async listDocuments(body) {
    return this.request("documents.list", body);
  }

  /**
   * Fetch all documents accessible to the token.
   *
   * @returns {Promise<Array<Record<string, unknown>>>}
   */
  async listAllDocumentsForLookup() {
    const results = [];
    let offset = 0;
    const limit = 25;

    while (true) {
      const response = await this.listDocuments({
        limit,
        offset,
        sort: "updatedAt",
        direction: "DESC",
      });

      const current = response.data || [];
      results.push(...current);

      if (!current.length || current.length < limit) {
        return results;
      }

      offset += limit;
    }
  }

  /**
   * Create a document with markdown content.
   *
   * @param {Record<string, unknown>} payload
   * @returns {Promise<Record<string, unknown>>}
   */
  async createDocument(payload) {
    const response = await this.request("documents.create", payload);
    return response.data;
  }

  /**
   * Update an existing document.
   *
   * @param {Record<string, unknown>} payload
   * @returns {Promise<Record<string, unknown>>}
   */
  async updateDocument(payload) {
    const response = await this.request("documents.update", payload);
    return response.data;
  }
}

module.exports = {
  OutlineApiError,
  OutlineClient,
};
