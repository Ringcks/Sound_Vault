using Microsoft.EntityFrameworkCore;
using Npgsql;
using SoundVault.Api.Data;

namespace SoundVault.Api.Projects;

public sealed class PostgresProjectStore(SoundVaultDb db) : IProjectStore
{
    public Task<Project[]> ListAsync() => db.Projects.AsNoTracking()
        .OrderBy(p => EF.Property<string>(p, "NormalizedName")).ToArrayAsync();

    public Task<Project?> FindAsync(Guid id) => db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Id == id);

    public async Task<Project> CreateAsync(string name)
    {
        var now = DatabaseTime();
        var project = new Project(Guid.NewGuid(), name.Trim(), now, now);
        db.Projects.Add(project);
        await SaveAsync();
        return project;
    }

    public async Task<Project?> RenameAsync(Guid id, string name)
    {
        var project = await FindAsync(id);
        if (project == null || project.Name == name.Trim()) return project;
        var renamed = project with { Name = name.Trim(), UpdatedAt = DatabaseTime() };
        db.Attach(renamed);
        db.Entry(renamed).Property(p => p.Name).IsModified = true;
        db.Entry(renamed).Property(p => p.UpdatedAt).IsModified = true;
        try { await SaveAsync(); }
        catch (DbUpdateConcurrencyException) { return null; }
        return renamed;
    }

    public async Task<bool> DeleteAsync(Guid id) =>
        await db.Projects.Where(p => p.Id == id).ExecuteDeleteAsync() != 0;

    // PostgreSQL stores timestamps with microsecond precision.
    private static DateTimeOffset DatabaseTime()
    {
        var now = DateTimeOffset.UtcNow;
        return now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
    }

    private async Task SaveAsync()
    {
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new DuplicateProjectException();
        }
    }
}
