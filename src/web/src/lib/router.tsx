"use client";

import NextLink from "next/link";
import { usePathname, useRouter, useSearchParams as useNextSearchParams } from "next/navigation";
import { useCallback, useEffect, type ComponentProps } from "react";
import { useLocale } from "@/i18n/LocaleProvider";
import { localizePath, splitLocale } from "@/i18n/paths";

export { useParams } from "next/navigation";

/**
 * Navigation for components, in app paths without the locale prefix (`/cart`, `/movies/{id}`): links and navigation
 * add the prefix of the current locale (spec 11 §3), so components do not care which language the page is in. The
 * names follow React Router, which the app used before Next.js (I23), so the components changed only their imports.
 */

/** The current path without the locale prefix: `/ru/cart` → `/cart`. */
export function useAppPath(): string {
  return splitLocale(usePathname()).path;
}

/** The current path and query string, without the locale prefix. */
export function useLocation(): { pathname: string; search: string } {
  const pathname = useAppPath();
  const query = useNextSearchParams().toString();
  return { pathname, search: query ? `?${query}` : "" };
}

export interface NavigateOptions {
  replace?: boolean;
  /** Scroll to the top after the navigation (default true). */
  scroll?: boolean;
}

export function useNavigate(): (to: string, options?: NavigateOptions) => void {
  const router = useRouter();
  const locale = useLocale();
  return useCallback(
    (to: string, options?: NavigateOptions) => {
      const href = localizePath(to, locale);
      const scroll = options?.scroll ?? true;
      if (options?.replace) {
        router.replace(href, { scroll });
      } else {
        router.push(href, { scroll });
      }
    },
    [router, locale],
  );
}

/** The query string and a setter that navigates to the same path with a new one (without scrolling). */
export function useSearchParams(): [
  URLSearchParams,
  (next: URLSearchParams, options?: { replace?: boolean }) => void,
] {
  const params = useNextSearchParams();
  const path = useAppPath();
  const navigate = useNavigate();
  const setParams = useCallback(
    (next: URLSearchParams, options?: { replace?: boolean }) => {
      const query = next.toString();
      navigate(query ? `${path}?${query}` : path, { replace: options?.replace, scroll: false });
    },
    [navigate, path],
  );
  return [new URLSearchParams(params.toString()), setParams];
}

type LinkProps = Omit<ComponentProps<typeof NextLink>, "href"> & { to: string };

export function Link({ to, ...props }: LinkProps) {
  const locale = useLocale();
  return <NextLink href={localizePath(to, locale)} {...props} />;
}

type NavLinkProps = Omit<LinkProps, "className"> & {
  /** Active only on this exact path, not on the paths below it. */
  end?: boolean;
  className?: string | ((state: { isActive: boolean }) => string);
};

/** A link that knows whether it points at the current page (`aria-current="page"`). */
export function NavLink({ to, end = false, className, ...props }: NavLinkProps) {
  const path = useAppPath();
  const target = to.split("?")[0] ?? to;
  const isActive = path === target || (!end && target !== "/" && path.startsWith(`${target}/`));
  return (
    <Link
      to={to}
      aria-current={isActive ? "page" : undefined}
      className={typeof className === "function" ? className({ isActive }) : className}
      {...props}
    />
  );
}

/** Navigates once it is rendered (a redirect decided on the client, e.g. to the sign-in page). */
export function Navigate({ to, replace = false }: { to: string; replace?: boolean }) {
  const navigate = useNavigate();
  useEffect(() => {
    navigate(to, { replace });
  }, [navigate, to, replace]);
  return null;
}
