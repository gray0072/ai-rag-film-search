import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// The Next.js router and links in memory (src/test/memoryRouter.tsx); renderApp(url) sets the URL.
vi.mock("next/navigation", async () => {
  const memory = await import("./memoryRouter");
  return {
    useRouter: memory.useRouter,
    usePathname: memory.usePathname,
    useSearchParams: memory.useSearchParams,
    useParams: memory.useParams,
  };
});
vi.mock("next/link", async () => {
  const memory = await import("./memoryRouter");
  return { default: memory.Link };
});

// jsdom has no ResizeObserver; Radix primitives (checkbox) measure themselves with it.
class ResizeObserverStub {
  observe() {
    // Nothing to measure in jsdom.
  }
  unobserve() {
    // Nothing to measure in jsdom.
  }
  disconnect() {
    // Nothing to measure in jsdom.
  }
}
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = ResizeObserverStub;
}

// jsdom does not lay out, so it has no scrolling either; the chat scrolls to its last message. (Tests of server code
// run in the node environment, without a DOM.)
if (typeof Element !== "undefined") {
  Element.prototype.scrollIntoView = () => {
    // Nothing to scroll in jsdom.
  };
}

afterEach(() => {
  cleanup();
  if (typeof document !== "undefined") {
    // The language cookie of the switcher.
    document.cookie = "filmsearch-locale=; max-age=0; path=/";
  }
});
