using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FilmSearch.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class I24_AddMovieSlugs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Expand / contract (spec 10 §6) in one migration: a nullable column and its unique index (NULLs do not
            // collide), a backfill of the existing movies, then NOT NULL. Running API replicas of the previous version
            // do not write movies (only the seed and the Worker do), so no row is added without a slug meanwhile.
            migrationBuilder.AddColumn<string>(
                name: "slug",
                schema: "catalog",
                table: "movies",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_movies_slug",
                schema: "catalog",
                table: "movies",
                column: "slug",
                unique: true);

            // The rules of FilmSearch.Core.Catalog.MovieSlug in SQL, frozen with this migration (Russian and Ukrainian
            // Cyrillic, the Latin letters of European languages). MovieSlugBackfillTests checks that both agree.
            migrationBuilder.Sql(
                """
                CREATE FUNCTION catalog.i24_movie_slug(title text, year integer) RETURNS text
                LANGUAGE sql IMMUTABLE AS $fn$
                    WITH lowered AS (
                        SELECT regexp_replace(lower(normalize(title, NFC)), '[''’ʼ]', '', 'g') AS s
                    ), latin AS (
                        SELECT translate(
                            replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
                                s, 'щ', 'shch'), 'ж', 'zh'), 'х', 'kh'), 'ц', 'ts'), 'ч', 'ch'), 'ш', 'sh'), 'ю', 'yu'), 'я', 'ya'),
                                'ї', 'yi'), 'є', 'ye'), 'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe'), 'þ', 'th'),
                            'абвгдеёзийклмнопрстуфыэіґøđðłı'
                                || 'àáâãäåāăąçćĉċčďèéêëēĕėęěĝğġģĥìíîïĩīĭįĵķĺļľñńņňòóôõöōŏőŕŗřśŝşšșţťțùúûüũūŭůűųŵýÿŷźżž'
                                || 'ъь',
                            'abvgdeeziyklmnoprstufyeigoddli'
                                || 'aaaaaaaaacccccdeeeeeeeeegggghiiiiiiiijklllnnnnoooooooorrrssssstttuuuuuuuuuuwyyyzzz') AS s
                        FROM lowered
                    ), words AS (
                        SELECT trim(both '-' from regexp_replace(s, '[^a-z0-9]+', '-', 'g')) AS s FROM latin
                    ), shortened AS (
                        SELECT CASE
                            WHEN length(s) <= 80 THEN s
                            WHEN substr(s, 81, 1) = '-' THEN rtrim(left(s, 80), '-')
                            WHEN position('-' in left(s, 80)) > 1 THEN rtrim(regexp_replace(left(s, 80), '-[^-]*$', ''), '-')
                            ELSE left(s, 80)
                        END AS s
                        FROM words
                    )
                    SELECT CASE WHEN s = '' THEN 'movie' ELSE s END || COALESCE('-' || year::text, '') FROM shortened
                $fn$;
                """);

            // Collisions get -2, -3 in order of creation, like new movies in CatalogWriter.
            migrationBuilder.Sql(
                """
                DO $$
                DECLARE
                    movie record;
                    base text;
                    candidate text;
                    number integer;
                BEGIN
                    FOR movie IN SELECT id, title, year FROM catalog.movies WHERE slug IS NULL ORDER BY created_at, id LOOP
                        base := catalog.i24_movie_slug(movie.title, movie.year);
                        candidate := base;
                        number := 1;
                        WHILE EXISTS (SELECT 1 FROM catalog.movies WHERE slug = candidate) LOOP
                            number := number + 1;
                            candidate := base || '-' || number;
                        END LOOP;
                        UPDATE catalog.movies SET slug = candidate WHERE id = movie.id;
                    END LOOP;
                END
                $$;
                """);

            migrationBuilder.Sql("DROP FUNCTION catalog.i24_movie_slug(text, integer);");
            migrationBuilder.Sql("ALTER TABLE catalog.movies ALTER COLUMN slug SET NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_movies_slug",
                schema: "catalog",
                table: "movies");

            migrationBuilder.DropColumn(
                name: "slug",
                schema: "catalog",
                table: "movies");
        }
    }
}
