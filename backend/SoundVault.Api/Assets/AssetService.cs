using Microsoft.EntityFrameworkCore;
using SoundVault.Api.Data;

namespace SoundVault.Api.Assets;

public sealed class AssetService(SoundVaultDb db)
{
    public async Task<AssetPage> SearchAsync(AssetQuery query, CancellationToken ct)
    {
        var rows = db.Assets.AsNoTracking();
        if (query.ProjectId is Guid project) rows = rows.Where(a => a.ProjectId == project);
        if (!string.IsNullOrWhiteSpace(query.Category))
            rows = rows.Where(a => a.Category == query.Category.Trim());
        if (!string.IsNullOrWhiteSpace(query.Tag))
            rows = rows.Where(a => a.Tags.Any(t => t.Name == query.Tag.Trim()));
        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim().ToLowerInvariant();
            rows = rows.Where(a => a.Name.ToLower().Contains(term) || a.FileName.ToLower().Contains(term) ||
                a.Notes.ToLower().Contains(term) || a.Category.ToLower().Contains(term) ||
                (a.Project != null && a.Project.Name.ToLower().Contains(term)) ||
                a.Tags.Any(t => t.Name.ToLower().Contains(term)));
        }
        var total = await rows.CountAsync(ct);
        var items = await rows.OrderByDescending(a => a.CreatedAt).ThenBy(a => a.Id)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Include(a => a.Tags).ToListAsync(ct);
        return new(query.Page, query.PageSize, total, items.Select(AssetResponse.From).ToArray());
    }

    // Call within the metadata transaction so failed edits leave no new tags.
    public async Task ApplyAsync(IEnumerable<AudioAsset> assets, AssetFields fields, CancellationToken ct)
    {
        List<Tag>? tags = null;
        if (fields.Tags != null)
        {
            var names = fields.Tags.Select(t => t.Trim()).Distinct().Order(StringComparer.Ordinal).ToArray();
            foreach (var name in names)
                await db.Database.ExecuteSqlInterpolatedAsync(
                    $"INSERT INTO \"Tags\" (\"Name\") VALUES ({name}) ON CONFLICT DO NOTHING", ct);
            tags = await db.Tags.Where(t => names.Contains(t.Name)).ToListAsync(ct);
        }

        var now = DateTimeOffset.UtcNow;
        foreach (var asset in assets)
        {
            if (fields.Name != null) asset.Name = fields.Name.Trim();
            if (fields.Category != null) asset.Category = fields.Category.Trim();
            if (fields.Notes != null) asset.Notes = fields.Notes.Trim();
            if (fields.Unassign || fields.ProjectId.HasValue) asset.ProjectId = fields.ProjectId;
            if (tags != null)
            {
                asset.Tags.Clear();
                asset.Tags.AddRange(tags);
            }
            asset.UpdatedAt = now;
        }
        await db.SaveChangesAsync(ct);
    }
}
