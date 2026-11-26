using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FilmSearch.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class I26_AddPersonSlugs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Expand / contract in one migration, like I24_AddMovieSlugs: a nullable column and its unique index, a
            // backfill of the existing people, then NOT NULL. Only the seed and the Worker create people.
            migrationBuilder.AddColumn<string>(
                name: "slug",
                schema: "catalog",
                table: "people",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_people_slug",
                schema: "catalog",
                table: "people",
                column: "slug",
                unique: true);

            // The rules of FilmSearch.Core.Catalog.PersonSlug (the words of MovieSlug, no year, fallback "person") in SQL,
            // frozen with this migration. PersonSlugApiTests checks that both agree.
            migrationBuilder.Sql(
                """
                CREATE FUNCTION catalog.i26_person_slug(name text) RETURNS text
                LANGUAGE sql IMMUTABLE AS $fn$
                    WITH lowered AS (
                        SELECT regexp_replace(lower(normalize(name, NFC)), '[''’ʼ]', '', 'g') AS s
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
                    SELECT CASE WHEN s = '' THEN 'person' ELSE s END FROM shortened
                $fn$;
                """);

            // Collisions get -2, -3 in order of creation (ids are Guid v7), like new people in CatalogWriter.
            migrationBuilder.Sql(
                """
                DO $$
                DECLARE
                    person record;
                    base text;
                    candidate text;
                    number integer;
                BEGIN
                    FOR person IN SELECT id, name FROM catalog.people WHERE slug IS NULL ORDER BY id LOOP
                        base := catalog.i26_person_slug(person.name);
                        candidate := base;
                        number := 1;
                        WHILE EXISTS (SELECT 1 FROM catalog.people WHERE slug = candidate) LOOP
                            number := number + 1;
                            candidate := base || '-' || number;
                        END LOOP;
                        UPDATE catalog.people SET slug = candidate WHERE id = person.id;
                    END LOOP;
                END
                $$;
                """);

            migrationBuilder.Sql("DROP FUNCTION catalog.i26_person_slug(text);");
            migrationBuilder.Sql("ALTER TABLE catalog.people ALTER COLUMN slug SET NOT NULL;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_people_slug",
                schema: "catalog",
                table: "people");

            migrationBuilder.DropColumn(
                name: "slug",
                schema: "catalog",
                table: "people");
        }
    }
}
