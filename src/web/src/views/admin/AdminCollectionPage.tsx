"use client";

import { AlertCircle, ArrowDown, ArrowLeft, ArrowUp, X } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { problemStatus } from "@/api/problem";
import type { AdminCollection } from "@/api/types";
import { EmptyState, ErrorState } from "@/components/StatusMessages";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useRefreshAdmin } from "@/features/admin/admin";
import { AdminSection } from "@/features/admin/AdminLayout";
import {
  draftOf,
  fieldErrors,
  isDirty,
  moveMember,
  removeMember,
  setText,
  type CollectionDraft,
} from "@/features/admin/collections";
import { CollectionIntro } from "@/features/collections/CollectionIntro";
import { formatDateTime } from "@/lib/format";
import { collectionPath } from "@/lib/paths";
import { Link, useNavigate, useParams } from "@/lib/router";
import { CollectionStatusBadge } from "./AdminCollectionsPage";

/**
 * One collection (I27): the person's review before publishing. Members with the search scores that found them (reorder,
 * remove), the title and intro in every locale (edit, or let the model write them again while it is a draft), and
 * publish / unpublish. The API checks every publication and every edit of a published collection; its errors are shown
 * next to the fields.
 */
export function AdminCollectionPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const collection = api.useQuery("get", "/api/admin/collections/{id}", {
    params: { path: { id } },
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/admin/collections">
            <ArrowLeft aria-hidden />
            {t("admin.collections.back")}
          </Link>
        </Button>
      </div>
      {collection.isPending ? (
        <div role="status" aria-label={t("common.loading")}>
          <Skeleton className="h-60 w-full" />
        </div>
      ) : collection.isError ? (
        problemStatus(collection.error) === 404 ? (
          <EmptyState>{t("admin.collections.notFound")}</EmptyState>
        ) : (
          <ErrorState onRetry={() => void collection.refetch()} />
        )
      ) : (
        // A new version of the collection (after a save) starts the form again.
        <CollectionEditor key={collection.data.updatedAt} collection={collection.data} />
      )}
    </div>
  );
}

function CollectionEditor({ collection }: { collection: AdminCollection }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const refresh = useRefreshAdmin();
  const [draft, setDraft] = useState<CollectionDraft>(() => draftOf(collection));
  const path = { params: { path: { id: collection.id } } };
  const onSuccess = () => void refresh();

  const save = api.useMutation("put", "/api/admin/collections/{id}", { onSuccess });
  const rewrite = api.useMutation("post", "/api/admin/collections/{id}/texts", { onSuccess });
  const publish = api.useMutation("post", "/api/admin/collections/{id}/publish", { onSuccess });
  const unpublish = api.useMutation("post", "/api/admin/collections/{id}/unpublish", {
    onSuccess,
  });
  const remove = api.useMutation("delete", "/api/admin/collections/{id}", {
    onSuccess: () => {
      void refresh();
      navigate("/admin/collections");
    },
  });

  const busy = [save, rewrite, publish, unpublish, remove].some((m) => m.isPending);
  const dirty = isDirty(draft, collection);
  const errors = { ...fieldErrors(save.error), ...fieldErrors(publish.error) };
  const published = collection.status === "published";
  const items = new Map(collection.items.map((item) => [item.movie.id, item]));
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 4 });
  const heading =
    collection.texts.find((text) => text.locale === "en" && text.title.length > 0)?.title ??
    collection.theme;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">{heading}</h2>
        <CollectionStatusBadge status={collection.status} />
        {published && (
          <Link to={collectionPath(collection.slug)} className="text-sm underline">
            {t("admin.collections.open")}
          </Link>
        )}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        <Field label={t("admin.collections.theme")}>{collection.theme}</Field>
        <Field label={t("admin.collections.prompt")}>
          {collection.introPromptId ?? t("admin.collections.editedByHand")}
        </Field>
        <Field label={t("admin.collections.columns.updated")}>
          {formatDateTime(collection.updatedAt, i18n.language)}
        </Field>
      </dl>

      {collection.introError && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden />
          <AlertTitle>{t("admin.collections.introError")}</AlertTitle>
          <AlertDescription>{collection.introError}</AlertDescription>
        </Alert>
      )}
      <Problems errors={errors} />
      {(rewrite.isError || unpublish.isError || remove.isError) && (
        <p role="alert" className="text-sm text-destructive">
          {t("admin.collections.actionFailed")}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy || !dirty}
          onClick={() => {
            save.mutate({
              ...path,
              body: {
                texts: draft.texts,
                movieIds: draft.movieIds,
                slug: collection.slugLocked ? null : draft.slug,
              },
            });
          }}
        >
          {t("admin.collections.save")}
        </Button>
        {published ? (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              unpublish.mutate(path);
            }}
          >
            {t("admin.collections.unpublish")}
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              disabled={busy || dirty}
              title={dirty ? t("admin.collections.saveFirst") : undefined}
              onClick={() => {
                publish.mutate(path);
              }}
            >
              {t("admin.collections.publish")}
            </Button>
            <Button
              variant="outline"
              disabled={busy || dirty || collection.items.length === 0}
              onClick={() => {
                rewrite.mutate(path);
              }}
            >
              {rewrite.isPending
                ? t("admin.collections.rewriting")
                : t("admin.collections.rewrite")}
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            if (window.confirm(t("admin.collections.deleteConfirm"))) {
              remove.mutate(path);
            }
          }}
        >
          {t("admin.collections.delete")}
        </Button>
      </div>
      {dirty && !published && (
        <p className="text-sm text-muted-foreground">{t("admin.collections.saveFirst")}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <AdminSection
          title={t("admin.collections.texts")}
          description={t("admin.collections.textsHint")}
        >
          <SlugField
            value={draft.slug}
            locked={collection.slugLocked}
            errors={errors.slug}
            onChange={(slug) => {
              setDraft({ ...draft, slug });
            }}
          />
          {draft.texts.map((text) => (
            <TextFields
              key={text.locale}
              locale={text.locale}
              title={text.title}
              intro={text.intro}
              errors={errors}
              onChange={(field, value) => {
                setDraft(setText(draft, text.locale, field, value));
              }}
            />
          ))}
        </AdminSection>

        <AdminSection
          title={t("admin.collections.members", { count: draft.movieIds.length })}
          description={t("admin.collections.membersHint")}
        >
          {errors.movieIds && <FieldErrors messages={errors.movieIds} />}
          <ol aria-label={t("admin.collections.columns.movies")} className="flex flex-col gap-1">
            {draft.movieIds.map((movieId, index) => {
              const item = items.get(movieId);
              if (!item) {
                return null;
              }
              const label = item.movie.year
                ? `${item.movie.title} (${String(item.movie.year)})`
                : item.movie.title;
              return (
                <li key={movieId} className="flex items-center gap-2 border-t py-1 text-sm">
                  <span className="w-6 text-right text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {item.score === null ? "–" : number.format(item.score)}
                  </span>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={index === 0}
                    aria-label={t("admin.collections.moveUp", { title: label })}
                    onClick={() => {
                      setDraft(moveMember(draft, index, -1));
                    }}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={index === draft.movieIds.length - 1}
                    aria-label={t("admin.collections.moveDown", { title: label })}
                    onClick={() => {
                      setDraft(moveMember(draft, index, 1));
                    }}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={t("admin.collections.remove", { title: label })}
                    onClick={() => {
                      setDraft(removeMember(draft, movieId));
                    }}
                  >
                    <X aria-hidden />
                  </Button>
                </li>
              );
            })}
          </ol>
        </AdminSection>
      </div>
    </div>
  );
}

function SlugField({
  value,
  locked,
  errors,
  onChange,
}: {
  value: string;
  locked: boolean;
  errors: string[] | undefined;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="font-medium">
        {t("admin.collections.slug")}
      </Label>
      <Input
        id={id}
        value={value}
        disabled={locked}
        maxLength={100}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <p className="text-xs text-muted-foreground">
        {locked ? t("admin.collections.slugLocked") : t("admin.collections.slugHint")}
      </p>
      {errors && <FieldErrors messages={errors} />}
    </div>
  );
}

function TextFields({
  locale,
  title,
  intro,
  errors,
  onChange,
}: {
  locale: string;
  title: string;
  intro: string;
  errors: Record<string, string[]>;
  onChange: (field: "title" | "intro", value: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const localeNames: Record<string, string> = {
    en: t("admin.collections.locale.en"),
    ru: t("admin.collections.locale.ru"),
    sv: t("admin.collections.locale.sv"),
  };
  const titleErrors = errors[`texts.${locale}.title`];
  const introErrors = errors[`texts.${locale}.intro`];
  return (
    <fieldset className="flex flex-col gap-2 border-t pt-3">
      <legend className="text-sm font-semibold">{localeNames[locale] ?? locale}</legend>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-title`}>{t("admin.collections.title")}</Label>
        <Input
          id={`${id}-title`}
          value={title}
          maxLength={100}
          onChange={(event) => {
            onChange("title", event.target.value);
          }}
        />
        {titleErrors && <FieldErrors messages={titleErrors} />}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-intro`}>{t("admin.collections.intro")}</Label>
        <Textarea
          id={`${id}-intro`}
          value={intro}
          rows={6}
          maxLength={3000}
          onChange={(event) => {
            onChange("intro", event.target.value);
          }}
        />
        {introErrors && <FieldErrors messages={introErrors} />}
      </div>
      {intro && (
        <div className="rounded-md bg-muted p-3 text-sm">
          <CollectionIntro intro={intro} />
        </div>
      )}
    </fieldset>
  );
}

function Problems({ errors }: { errors: Record<string, string[]> }) {
  const { t } = useTranslation();
  const entries = Object.entries(errors);
  if (entries.length === 0) {
    return null;
  }
  return (
    <Alert variant="destructive">
      <AlertCircle aria-hidden />
      <AlertTitle>{t("admin.collections.problems")}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">
          {entries.map(([field, messages]) => (
            <li key={field}>
              <code>{field}</code>: {messages.join(" ")}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

function FieldErrors({ messages }: { messages: string[] }) {
  return <p className="text-sm text-destructive">{messages.join(" ")}</p>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}
