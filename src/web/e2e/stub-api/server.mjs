// A stand-in for the catalog part of the API, for the server rendering tests (npm run e2e:ssr): answers from JSON
// recorded from the real API (data/, three movies in en, ru and sv). Server rendering calls it as API_INTERNAL_URL.
//   node e2e/stub-api/server.mjs [port]     (default 4180)
// I24: slugs, the sitemap data, genre filters, and the slug `api-error-2000`, which answers 500 (an API outage).
// I26: person pages built from the credits of the recorded movies (each person is in one movie, so every page is
// `noindex` and the people sitemap is empty), and the slug `api-error-person`, which answers 500.
// I27: one published collection of the three movies (`the-stub-collection`), the collection links and sitemap, and the
// slug `api-error-collection`, which answers 500; any other collection slug is a draft or unknown (404).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const port = Number(process.argv[2] ?? process.env.STUB_API_PORT ?? 4180);
const dataDir = path.join(import.meta.dirname, "data");

function readJson(name) {
    const file = path.join(dataDir, name);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined;
}

function locale(request) {
    const tag = (request.headers["accept-language"] ?? "en").split(",")[0].split("-")[0].trim();
    return ["en", "ru", "sv"].includes(tag) ? tag : "en";
}

function send(response, status, body) {
    response.writeHead(status, {
        "Content-Type": status < 400 ? "application/json" : "application/problem+json",
    });
    response.end(JSON.stringify(body));
}

const notFound = { type: "about:blank", title: "Not Found", status: 404 };

/** The recorded movie list of a locale, filtered and paged like the API (genre filter, page). */
function movieList(url, lang) {
    const all = readJson(`movies.${lang}.json`);
    const genre = url.searchParams.get("genres");
    const page = Number(url.searchParams.get("page") ?? "1");
    const items = genre
        ? all.items.filter((movie) => movie.genres.some((g) => g.slug === genre))
        : all.items;
    return { ...all, items: page === 1 ? items : [], page, total: items.length };
}

/** When a movie's data last changed: fixed, the recordings have no such field. */
const updatedAt = "2026-11-20T08:00:00+00:00";

/** Like the API's `PersonDetails.MinIndexedMovies`. */
const minIndexedMovies = 2;

/** A person of the recorded credits, like `GET /api/people/{slug}`: movies by role, newest first. */
function person(slug, lang) {
    const summaries = readJson(`movies.${lang}.json`).items;
    let found;
    const roles = { directed: [], written: [], cast: [] };
    for (const summary of summaries) {
        const movie = readJson(`movie.${summary.id}.${lang}.json`);
        for (const [role, credits] of [
            ["directed", movie.directors],
            ["written", movie.writers],
            ["cast", movie.cast],
        ]) {
            const credit = credits.find((item) => item.slug === slug);
            if (credit) {
                found = credit;
                roles[role].push({ movie: summary, character: credit.character ?? null });
            }
        }
    }
    if (!found) {
        return undefined;
    }
    const movieIds = new Set(
        Object.values(roles).flatMap((items) => items.map((item) => item.movie.id)),
    );
    return {
        id: found.id,
        slug,
        tmdbId: null,
        name: found.name,
        movieCount: movieIds.size,
        ...roles,
    };
}

/** Slugs of every person of the recordings. */
function personSlugs() {
    const movies = readJson("movies.en.json").items.map((m) => readJson(`movie.${m.id}.en.json`));
    return [
        ...new Set(
            movies.flatMap((m) => [...m.directors, ...m.writers, ...m.cast].map((p) => p.slug)),
        ),
    ];
}

/** I27: one published collection of all recorded movies, with texts per locale (written for the stub, not recorded). */
const collectionSlug = "the-stub-collection";
const collectionTexts = {
    en: {
        title: "The stub collection",
        intro: "Three movies of the recorded catalog, kept together for the tests.\n\nThe first one is **{first}**.",
    },
    ru: {
        title: "Тестовая подборка",
        intro: "Три фильма из записанного каталога, собранные для тестов.\n\nПервый из них — **{first}**.",
    },
    sv: {
        title: "Testsamlingen",
        intro: "Tre filmer ur den inspelade katalogen, samlade för testerna.\n\nDen första är **{first}**.",
    },
};

/** The collection like `GET /api/collections/{slug}`. */
function collection(lang) {
    const movies = readJson(`movies.${lang}.json`).items;
    const texts = collectionTexts[lang];
    return {
        id: "0190a000-0000-7000-8000-0000000c0001",
        slug: collectionSlug,
        title: texts.title,
        intro: texts.intro.replace("{first}", movies[0].title),
        movies,
        updatedAt,
    };
}

/** The collection as a list entry (`GET /api/collections`). */
function collectionSummary(lang) {
    const { id, slug, title, movies } = collection(lang);
    return {
        id,
        slug,
        title,
        movieCount: movies.length,
        posterPaths: movies.map((m) => m.posterPath).filter(Boolean),
        updatedAt,
    };
}

http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://stub");
    const lang = locale(request);
    // Requests are logged, so a test failure shows what server rendering asked for.
    console.log(`${request.method} ${url.pathname}${url.search} (${lang})`);

    if (request.method !== "GET") {
        return send(response, 405, { title: "Method Not Allowed", status: 405 });
    }
    if (url.pathname === "/health") {
        return send(response, 200, "Healthy");
    }
    if (url.pathname === "/api/genres") {
        return send(response, 200, readJson(`genres.${lang}.json`));
    }
    if (url.pathname === "/api/movies") {
        return send(response, 200, movieList(url, lang));
    }
    if (url.pathname === "/api/catalog/sitemap") {
        const movies = readJson("movies.en.json").items;
        const genres = [
            ...new Set(movies.flatMap((movie) => movie.genres.map((g) => g.slug))),
        ].sort();
        const page = Number(url.searchParams.get("page") ?? "1");
        const pageSize = Number(url.searchParams.get("pageSize") ?? "10000");
        return send(response, 200, {
            movies: movies
                .slice((page - 1) * pageSize, page * pageSize)
                .map((movie) => ({ slug: movie.slug, updatedAt })),
            genres,
            page,
            pageSize,
            total: movies.length,
        });
    }
    if (url.pathname === "/api/catalog/sitemap/people") {
        const people = personSlugs()
            .map((slug) => person(slug, "en"))
            .filter((item) => item.movieCount >= minIndexedMovies)
            .map((item) => ({ slug: item.slug, updatedAt }));
        const page = Number(url.searchParams.get("page") ?? "1");
        const pageSize = Number(url.searchParams.get("pageSize") ?? "10000");
        return send(response, 200, {
            people: people.slice((page - 1) * pageSize, page * pageSize),
            page,
            pageSize,
            total: people.length,
        });
    }
    if (url.pathname === "/api/catalog/sitemap/collections") {
        return send(response, 200, { collections: [{ slug: collectionSlug, updatedAt }] });
    }
    if (url.pathname === "/api/collections") {
        const movieId = url.searchParams.get("movieId");
        const inCollection =
            !movieId || collection(lang).movies.some((movie) => movie.id === movieId);
        return send(response, 200, inCollection ? [collectionSummary(lang)] : []);
    }
    const collectionPath = /^\/api\/collections\/([^/]+)$/.exec(url.pathname);
    if (collectionPath) {
        if (collectionPath[1] === "api-error-collection") {
            return send(response, 500, { title: "Internal Server Error", status: 500 });
        }
        return collectionPath[1] === collectionSlug
            ? send(response, 200, collection(lang))
            : send(response, 404, notFound);
    }
    const personSlug = /^\/api\/people\/([^/]+)$/.exec(url.pathname);
    if (personSlug) {
        if (personSlug[1] === "api-error-person") {
            return send(response, 500, { title: "Internal Server Error", status: 500 });
        }
        const body = person(personSlug[1], lang);
        return body ? send(response, 200, body) : send(response, 404, notFound);
    }
    const bySlug = /^\/api\/movies\/by-slug\/([^/]+)$/.exec(url.pathname);
    if (bySlug) {
        if (bySlug[1] === "api-error-2000") {
            return send(response, 500, { title: "Internal Server Error", status: 500 });
        }
        const movie = readJson("movies.en.json").items.find((item) => item.slug === bySlug[1]);
        return movie
            ? send(response, 200, readJson(`movie.${movie.id}.${lang}.json`))
            : send(response, 404, notFound);
    }
    const similar = /^\/api\/movies\/([0-9a-f-]+)\/similar$/.exec(url.pathname);
    if (similar) {
        return send(response, 200, []);
    }
    const movie = /^\/api\/movies\/([^/]+)$/.exec(url.pathname);
    if (movie) {
        const id = movie[1];
        if (!/^[0-9a-f-]{36}$/.test(id)) {
            return send(response, 400, { title: "Bad Request", status: 400 });
        }
        const body = readJson(`movie.${id}.${lang}.json`);
        return body ? send(response, 200, body) : send(response, 404, notFound);
    }
    return send(response, 404, notFound);
}).listen(port, () => {
    console.log(`Stub API on http://localhost:${port}`);
});
