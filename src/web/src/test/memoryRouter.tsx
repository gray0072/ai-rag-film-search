import { useMemo, useSyncExternalStore, type ComponentProps, type MouseEvent } from "react";

/**
 * In-memory stand-ins for `next/navigation` and `next/link` (mocked in setup.ts for every test): the URL lives here,
 * `router.push` / `replace` and link clicks change it, and the hooks re-render their components. Route parameters come
 * from the test route table (src/test/appRoutes.tsx).
 */
let current = new URL("http://localhost/");
const listeners = new Set<() => void>();
let paramsOf: (pathname: string) => Record<string, string> = () => ({});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function navigate(href: string) {
  current = new URL(href, current);
  // window.location follows, as in a browser (components read the query string from it in event handlers).
  window.history.pushState(null, "", current.pathname + current.search);
  for (const listener of listeners) {
    listener();
  }
}

export const memoryRouter = {
  /** Starts a test at a URL (before rendering). */
  reset(url: string, params: (pathname: string) => Record<string, string>) {
    current = new URL(url, "http://localhost");
    paramsOf = params;
    window.history.replaceState(null, "", current.pathname + current.search);
  },
  get pathname() {
    return current.pathname;
  },
  get search() {
    return current.search;
  },
  navigate,
};

const router = {
  push: (href: string) => {
    navigate(href);
  },
  replace: (href: string) => {
    navigate(href);
  },
  back: () => undefined,
  forward: () => undefined,
  refresh: () => undefined,
  prefetch: () => undefined,
};

export function useRouter() {
  return router;
}

export function usePathname() {
  return useSyncExternalStore(subscribe, () => current.pathname);
}

export function useSearchParams() {
  const search = useSyncExternalStore(subscribe, () => current.search);
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useParams() {
  const pathname = usePathname();
  return useMemo(() => paramsOf(pathname), [pathname]);
}

type LinkProps = Omit<ComponentProps<"a">, "href"> & {
  href: string;
  replace?: boolean;
  scroll?: boolean;
  prefetch?: boolean | null;
};

/** `next/link`: an anchor that navigates in memory on a plain left click. */
export function Link({ href, onClick, replace, scroll, prefetch, ...props }: LinkProps) {
  const onLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) {
      return;
    }
    event.preventDefault();
    navigate(href);
  };
  return <a href={href} onClick={onLinkClick} {...props} />;
}
