"use client";

import { useId, useState, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import type { AdminCollectionListItem } from "@/api/types";
import { EmptyState, ErrorState } from "@/components/StatusMessages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useRefreshAdmin } from "@/features/admin/admin";
import { AdminSection } from "@/features/admin/AdminLayout";
import { formatDateTime } from "@/lib/format";
import { Link, useNavigate } from "@/lib/router";

/**
 * Collections (I27): a new draft from a theme (hybrid search and the chat model, which can take a while) and the list
 * of drafts and published collections. Publishing happens on the page of one collection, after a person has read it.
 */
export function AdminCollectionsPage() {
  const { t } = useTranslation();
  const collections = api.useQuery("get", "/api/admin/collections");

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        {t("admin.collections.description")}
      </p>
      <NewCollection />
      <AdminSection title={t("admin.collections.list")}>
        {collections.isPending ? (
          <div role="status" aria-label={t("common.loading")}>
            <Skeleton className="h-20 w-full" />
          </div>
        ) : collections.isError ? (
          <ErrorState onRetry={() => void collections.refetch()} />
        ) : collections.data.length === 0 ? (
          <EmptyState>{t("admin.collections.empty")}</EmptyState>
        ) : (
          <CollectionTable collections={collections.data} />
        )}
      </AdminSection>
    </div>
  );
}

function NewCollection() {
  const { t } = useTranslation();
  const id = useId();
  const navigate = useNavigate();
  const refresh = useRefreshAdmin();
  const [theme, setTheme] = useState("");
  const create = api.useMutation("post", "/api/admin/collections", {
    onSuccess: (collection) => {
      void refresh();
      navigate(`/admin/collections/${collection.id}`);
    },
  });

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    create.mutate({ body: { theme: theme.trim() } });
  };

  return (
    <AdminSection
      title={t("admin.collections.new.title")}
      description={t("admin.collections.new.description")}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${id}-theme`} className="font-medium">
            {t("admin.collections.new.theme")}
          </Label>
          <Textarea
            id={`${id}-theme`}
            value={theme}
            rows={2}
            maxLength={200}
            placeholder={t("admin.collections.new.placeholder")}
            onChange={(event) => {
              setTheme(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={create.isPending || theme.trim().length < 3}>
            {create.isPending
              ? t("admin.collections.new.drafting")
              : t("admin.collections.new.submit")}
          </Button>
          {create.isPending && (
            <span role="status" className="text-sm text-muted-foreground">
              {t("admin.collections.new.wait")}
            </span>
          )}
          {create.isError && (
            <span role="alert" className="text-sm text-destructive">
              {t("admin.collections.new.failed")}
            </span>
          )}
        </div>
      </form>
    </AdminSection>
  );
}

function CollectionTable({ collections }: { collections: AdminCollectionListItem[] }) {
  const { t, i18n } = useTranslation();
  const head = "py-2 pr-3 font-medium";
  const cell = "py-2 pr-3";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className={head}>{t("admin.collections.columns.title")}</th>
            <th className={head}>{t("admin.collections.columns.status")}</th>
            <th className={head}>{t("admin.collections.columns.movies")}</th>
            <th className={head}>{t("admin.collections.columns.updated")}</th>
          </tr>
        </thead>
        <tbody>
          {collections.map((collection) => (
            <tr key={collection.id} className="border-t align-top">
              <td className={cell}>
                <Link
                  to={`/admin/collections/${collection.id}`}
                  className="font-medium hover:underline"
                >
                  {collection.title}
                </Link>
                <div className="text-xs text-muted-foreground">{collection.theme}</div>
              </td>
              <td className={cell}>
                <CollectionStatusBadge status={collection.status} />
              </td>
              <td className={`${cell} tabular-nums`}>{collection.movieCount}</td>
              <td className={cell}>{formatDateTime(collection.updatedAt, i18n.language)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CollectionStatusBadge({ status }: { status: AdminCollectionListItem["status"] }) {
  const { t } = useTranslation();
  return (
    <Badge variant={status === "published" ? "default" : "outline"}>
      {t(`admin.collections.status.${status}`)}
    </Badge>
  );
}
