using FilmSearch.Core.Catalog;
using FilmSearch.Core.Content;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace FilmSearch.Infrastructure.Persistence.Configurations.Content;

// EF Core mapping of the Content module (I27, ADR-0015): editorial content in the "content" schema. Members reference
// catalog movies by foreign key, like cart lines: a movie deleted from the catalog leaves its collections.

internal static class ContentSchema
{
    public const string Name = "content";
}

internal sealed class CollectionConfiguration : IEntityTypeConfiguration<Collection>
{
    public void Configure(EntityTypeBuilder<Collection> builder)
    {
        builder.ToTable("collections", ContentSchema.Name);
        builder.HasKey(c => c.Id);
        builder.Property(c => c.Id).ValueGeneratedNever();
        builder.Property(c => c.Slug).HasMaxLength(CollectionSlug.MaxLength);
        builder.Property(c => c.Status).HasConversion<string>().HasMaxLength(16);
        builder.Property(c => c.Theme).HasMaxLength(CollectionLimits.ThemeMaxLength);
        builder.Property(c => c.IntroPromptId).HasMaxLength(100);
        builder.Property(c => c.IntroError).HasMaxLength(2000);

        builder.HasIndex(c => c.Slug).IsUnique();
        // The public list and the sitemap read published collections only.
        builder.HasIndex(c => c.PublishedAt).HasFilter("status = 'Published'").HasDatabaseName("ix_collections_published");

        builder.HasMany(c => c.Translations)
            .WithOne()
            .HasForeignKey(t => t.CollectionId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasMany(c => c.Items)
            .WithOne()
            .HasForeignKey(i => i.CollectionId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class CollectionTranslationConfiguration : IEntityTypeConfiguration<CollectionTranslation>
{
    public void Configure(EntityTypeBuilder<CollectionTranslation> builder)
    {
        builder.ToTable("collection_translations", ContentSchema.Name);
        builder.HasKey(t => new { t.CollectionId, t.Locale });
        builder.Property(t => t.Locale).HasMaxLength(8);
        builder.Property(t => t.Title).HasMaxLength(CollectionLimits.TitleMaxLength);
        builder.Property(t => t.Intro).HasMaxLength(CollectionLimits.IntroMaxLength);
    }
}

internal sealed class CollectionItemConfiguration : IEntityTypeConfiguration<CollectionItem>
{
    public void Configure(EntityTypeBuilder<CollectionItem> builder)
    {
        builder.ToTable("collection_items", ContentSchema.Name);
        builder.HasKey(i => new { i.CollectionId, i.MovieId });

        builder.HasOne<Movie>().WithMany().HasForeignKey(i => i.MovieId).OnDelete(DeleteBehavior.Cascade);
        // The collections of a movie page.
        builder.HasIndex(i => i.MovieId);
    }
}
