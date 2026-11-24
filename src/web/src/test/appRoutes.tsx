import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ErrorState } from "@/components/StatusMessages";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { parseFilters, parsePage, parseSort, toListQuery } from "@/features/filters/filters";
import { useLocale } from "@/i18n/LocaleProvider";
import type { SupportedLanguage } from "@/i18n/languages";
import { useAppPath, useLocation } from "@/lib/router";
import { loadMovie, loadMovieList, loadSimilarMovies } from "@/server/catalog";
import { AdminAiPage } from "@/views/admin/AdminAiPage";
import { AdminCatalogPage } from "@/views/admin/AdminCatalogPage";
import { AdminEmbeddingsPage } from "@/views/admin/AdminEmbeddingsPage";
import { AdminJobPage } from "@/views/admin/AdminJobPage";
import { AdminJobsPage } from "@/views/admin/AdminJobsPage";
import { CartPage } from "@/views/CartPage";
import { CatalogPage } from "@/views/CatalogPage";
import { ChatPage } from "@/views/ChatPage";
import { CheckoutCancelPage } from "@/views/CheckoutCancelPage";
import { CheckoutSuccessPage } from "@/views/CheckoutSuccessPage";
import { LibraryPage } from "@/views/LibraryPage";
import { LoginPage } from "@/views/LoginPage";
import { MovieDetailsPage } from "@/views/MovieDetailsPage";
import { NotFoundPage } from "@/views/NotFoundPage";
import { RegisterPage } from "@/views/RegisterPage";
import { SearchPage } from "@/views/SearchPage";

/**
 * The routes of `src/app/[locale]` for component tests, matched on the app path (without the locale prefix). Server
 * pages run their real loaders (src/server) against `mockApi`, like the server would against the API, and render the
 * same view with the loaded props; a new URL loads again, and the old page stays until then (the transition of a
 * server navigation).
 */
interface Route {
  pattern: RegExp;
  names: string[];
  /** Routes with the same key keep their element mounted between them (a shared layout: the chat). */
  key: string;
  render: (params: Record<string, string>) => ReactNode;
}

function route(path: string, render: Route["render"], key = path): Route {
  const names: string[] = [];
  const pattern = new RegExp(
    `^${path.replace(/:(\w+)/g, (_, name: string) => {
      names.push(name);
      return "([^/]+)";
    })}$`,
  );
  return { pattern, names, key, render };
}

const admin = (page: ReactNode) => <AdminLayout>{page}</AdminLayout>;

const routes: Route[] = [
  route("/", () => <CatalogRoute />),
  route("/movies/:id", ({ id = "" }) => <MovieRoute id={id} />),
  route("/search", () => <SearchPage />),
  route("/cart", () => <CartPage />),
  route("/checkout/success", () => <CheckoutSuccessPage />),
  route("/checkout/cancel", () => <CheckoutCancelPage />),
  route("/library", () => (
    <RequireAuth>
      <LibraryPage />
    </RequireAuth>
  )),
  route("/login", () => <LoginPage />),
  route("/register", () => <RegisterPage />),
  route("/chat", () => <ChatPage />, "chat"),
  route("/chat/:id", () => <ChatPage />, "chat"),
  route("/admin", () => admin(<AdminCatalogPage />), "admin"),
  route("/admin/jobs", () => admin(<AdminJobsPage />), "admin"),
  route("/admin/jobs/:id", () => admin(<AdminJobPage />), "admin"),
  route("/admin/embeddings", () => admin(<AdminEmbeddingsPage />), "admin"),
  route("/admin/ai", () => admin(<AdminAiPage />), "admin"),
];

function match(path: string) {
  for (const candidate of routes) {
    const found = candidate.pattern.exec(path);
    if (found) {
      const params = Object.fromEntries(
        candidate.names.map((name, index) => [name, decodeURIComponent(found[index + 1] ?? "")]),
      );
      return { route: candidate, params };
    }
  }
  return undefined;
}

/** Route parameters of a pathname with or without a locale prefix (`useParams`). */
export function routeParams(pathname: string): Record<string, string> {
  const path = pathname.replace(/^\/(ru|sv|en)(?=\/|$)/, "") || "/";
  return match(path)?.params ?? {};
}

export function AppRoutes() {
  const path = useAppPath();
  const found = match(path);
  if (!found) {
    return <NotFoundPage />;
  }
  return <div key={found.route.key}>{found.route.render(found.params)}</div>;
}

/** A server page: loads with the server loader, keyed by locale and URL. */
function ServerRoute<T>({
  load,
  render,
}: {
  load: (locale: SupportedLanguage) => Promise<T>;
  render: (data: T) => ReactNode;
}) {
  const locale = useLocale();
  const { pathname, search } = useLocation();
  const page = useQuery({
    queryKey: ["server-page", locale, pathname, search],
    queryFn: () => load(locale),
    placeholderData: keepPreviousData,
  });
  if (page.isPending) {
    return null;
  }
  if (page.isError) {
    // app/[locale]/error.tsx
    return <ErrorState onRetry={() => void page.refetch()} />;
  }
  return render(page.data);
}

function CatalogRoute() {
  const { search } = useLocation();
  const query = new URLSearchParams(search);
  return (
    <ServerRoute
      load={(locale) =>
        loadMovieList(
          locale,
          toListQuery(
            parseFilters(query),
            parseSort(query.get("sort")),
            parsePage(query.get("page")),
          ),
        )
      }
      render={(movies) => <CatalogPage movies={movies} />}
    />
  );
}

function MovieRoute({ id }: { id: string }) {
  return (
    <ServerRoute
      load={async (locale) => {
        const [movie, similar] = await Promise.all([
          loadMovie(locale, id),
          loadSimilarMovies(locale, id),
        ]);
        return { movie, similar };
      }}
      render={({ movie, similar }) =>
        // notFound() in app/[locale]/movies/[id]/page.tsx
        movie ? <MovieDetailsPage movie={movie} similar={similar} /> : <NotFoundPage />
      }
    />
  );
}
