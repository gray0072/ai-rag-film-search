"use client";

import { Clapperboard, Search, ShoppingCart } from "lucide-react";
import { Suspense, useEffect, useRef, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, useAppPath, useNavigate } from "@/lib/router";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/features/admin/admin";
import { useCurrentUser } from "@/features/auth/auth";
import { useCart } from "@/features/cart/cart";
import { ChatDrawer } from "@/features/chat/ChatDrawer";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/i18n/LocaleProvider";
import { localizePath } from "@/i18n/paths";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { UserMenu } from "./UserMenu";

export function Header() {
  const { t } = useTranslation();
  // The chat page has the assistant already; elsewhere it opens in a drawer.
  const path = useAppPath();
  const onChatPage = path === "/chat" || path.startsWith("/chat/");
  const user = useCurrentUser();

  return (
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
          <Clapperboard className="size-5" aria-hidden />
          {t("app.name")}
        </Link>

        <nav aria-label={t("nav.main")} className="flex items-center gap-1 text-sm">
          <Button asChild variant="ghost" size="sm">
            <NavLink to="/" end>
              {t("nav.catalog")}
            </NavLink>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <NavLink to="/library">{t("nav.library")}</NavLink>
          </Button>
          {isAdmin(user.data) && (
            <Button asChild variant="ghost" size="sm">
              <NavLink to="/admin">{t("nav.admin")}</NavLink>
            </Button>
          )}
        </nav>

        <SearchForm />

        <div className="ml-auto flex items-center gap-1">
          {!onChatPage && <ChatDrawer />}
          <LanguageSwitcher />
          <CartLink />
          {/* The sign-in link returns to the current URL, query string included, which a prerendered page knows
              only in the browser. */}
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

/**
 * The search box. A plain `GET /search?q=…` form, so it works before the page is hydrated (the box is in the server
 * HTML, and fast typing or Enter can come first) and without JavaScript; once hydrated, it navigates on the client.
 * The query is read from the form, not from React state, for the same reason. It reads no query-string hook while
 * rendering: that would put it below a Suspense boundary, which React renders again (an empty box, the typed text
 * lost) when the router updates before the boundary is hydrated. `/search?q=…` opened directly fills it after mount.
 */
function SearchForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const locale = useLocale();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q && input.current?.value === "") {
      input.current.value = q;
    }
  }, []);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("q");
    const q = typeof value === "string" ? value.trim() : "";
    navigate(q ? `/search?${new URLSearchParams({ q }).toString()}` : "/search");
  };

  return (
    <form
      role="search"
      action={localizePath("/search", locale)}
      method="get"
      onSubmit={onSubmit}
      className="order-last flex w-full gap-1 md:order-none md:w-auto md:flex-1"
    >
      <Input
        ref={input}
        type="search"
        name="q"
        placeholder={t("search.placeholder")}
        aria-label={t("search.label")}
      />
      <Button type="submit" variant="outline" size="icon" aria-label={t("search.submit")}>
        <Search aria-hidden />
      </Button>
    </form>
  );
}

/** The cart icon with the number of lines; the count is part of the link name for screen readers. */
function CartLink() {
  const { t } = useTranslation();
  const cart = useCart();
  const count = cart.data?.items.length ?? 0;

  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link
        to="/cart"
        aria-label={count > 0 ? t("nav.cartWithItems", { items: count }) : t("nav.cart")}
      >
        <ShoppingCart aria-hidden />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-medium text-primary-foreground"
          >
            {count}
          </span>
        )}
      </Link>
    </Button>
  );
}
