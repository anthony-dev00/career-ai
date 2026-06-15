import "@testing-library/jest-dom/vitest"
import { beforeAll, afterAll, afterEach } from "vitest"
import { server } from "./mocks/server"

// jsdom does not implement ResizeObserver — but `@instructure/ui-truncate-text`
// (pulled in by curriculum components) calls `new ResizeObserver(...)` in
// `componentDidMount`, throwing a ReferenceError that aborts every render.
// A no-op stub satisfies the constructor + the methods Truncate calls.
if (typeof globalThis.ResizeObserver === "undefined") {
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  // @ts-expect-error — assigning a constructor to a global slot
  globalThis.ResizeObserver = ResizeObserverStub
}
// Same gap for IntersectionObserver — defensively stubbed for the same
// class of "browser-only API used during render" failures.
if (typeof globalThis.IntersectionObserver === "undefined") {
  class IntersectionObserverStub {
    readonly root = null
    readonly rootMargin = ""
    readonly thresholds: ReadonlyArray<number> = []
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }
  // @ts-expect-error — assigning a constructor to a global slot
  globalThis.IntersectionObserver = IntersectionObserverStub
}

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" })

  // Bridge jsdom's AbortSignal to undici's AbortSignal.
  //
  // jsdom installs its own AbortController/AbortSignal classes on globalThis,
  // but undici (Node's fetch implementation that MSW intercepts) does an
  // `instanceof AbortSignal` check using the *Node* AbortSignal class. Once
  // jsdom shadows the global, components that pass `signal: controller.signal`
  // to `fetch()` get a `RequestInit: Expected signal ... to be an instance of
  // AbortSignal` TypeError. There is no way to recover Node's original
  // AbortController/AbortSignal from inside the worker after jsdom has run,
  // so we wrap fetch (after MSW installs its interceptor) to drop the
  // signal — these tests don't exercise cancellation, only req/res.
  //
  // See: https://github.com/mswjs/msw/issues/1916
  const installedFetch = globalThis.fetch
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.signal) {
      const { signal: _signal, ...rest } = init
      return installedFetch(input, rest)
    }
    return installedFetch(input, init)
  }) as typeof fetch
})
afterEach(() => server.resetHandlers())
afterAll(() => server.close())
