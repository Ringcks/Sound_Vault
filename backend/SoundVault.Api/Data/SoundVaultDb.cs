using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using SoundVault.Api.Assets;
using SoundVault.Api.Projects;

namespace SoundVault.Api.Data;

public sealed class Member : IdentityUser
{
    public required string Access { get; init; }
    public bool Revoked { get; set; }
}

public sealed class SoundVaultDb(DbContextOptions<SoundVaultDb> options) : IdentityUserContext<Member>(options)
{
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<AudioAsset> Assets => Set<AudioAsset>();
    public DbSet<Tag> Tags => Set<Tag>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);
        var projects = model.Entity<Project>();
        projects.Property(p => p.Name).HasMaxLength(100);
        projects.Property<string>("NormalizedName").HasComputedColumnSql("upper(\"Name\")", stored: true);
        projects.HasIndex("NormalizedName").IsUnique();

        var assets = model.Entity<AudioAsset>();
        assets.Property(a => a.Name).HasMaxLength(255);
        assets.Property(a => a.FileName).HasMaxLength(255);
        assets.Property(a => a.Category).HasMaxLength(40);
        assets.Property(a => a.Notes).HasMaxLength(4000);
        assets.HasIndex(a => new { a.CreatedAt, a.Id });
        assets.HasIndex(a => a.Category);
        assets.HasOne(a => a.Project).WithMany().HasForeignKey(a => a.ProjectId)
            .OnDelete(DeleteBehavior.SetNull);
        model.Entity<Tag>().HasKey(t => t.Name);
        model.Entity<Tag>().Property(t => t.Name).HasMaxLength(64);
        assets.HasMany(a => a.Tags).WithMany().UsingEntity("AssetTags");
    }
}
