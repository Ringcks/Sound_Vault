using System.ComponentModel.DataAnnotations;

namespace SoundVault.Api.Assets;

public sealed record AssetResponse(Guid Id, string Name, string FileName, string ContentType,
    long SizeBytes, string Category, string Notes, Guid? ProjectId, string[] Tags,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt)
{
    public static AssetResponse From(AudioAsset a) => new(a.Id, a.Name, a.FileName, a.ContentType,
        a.SizeBytes, a.Category, a.Notes, a.ProjectId, a.Tags.Select(t => t.Name).Order().ToArray(),
        a.CreatedAt, a.UpdatedAt);
}

public sealed record AssetPage(int Page, int PageSize, int Total, AssetResponse[] Items);

public sealed class AssetQuery
{
    [MaxLength(255)] public string? Search { get; init; }
    [MaxLength(40)] public string? Category { get; init; }
    [MaxLength(64)] public string? Tag { get; init; }
    public Guid? ProjectId { get; init; }
    [Range(1, 1000000)] public int Page { get; init; } = 1;
    [Range(1, 100)] public int PageSize { get; init; } = 25;
}

public class AssetFields : IValidatableObject
{
    [MaxLength(255)] public string? Name { get; init; }
    [MaxLength(40)] public string? Category { get; init; }
    [MaxLength(4000)] public string? Notes { get; init; }
    public Guid? ProjectId { get; init; }
    public bool Unassign { get; init; }
    [MaxLength(32)] public string[]? Tags { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (Name != null && (string.IsNullOrWhiteSpace(Name) || Name.Any(char.IsControl)))
            yield return new("Enter a valid asset name.", [nameof(Name)]);
        if (Category != null && (string.IsNullOrWhiteSpace(Category) || Category.Any(char.IsControl)))
            yield return new("Enter a valid category.", [nameof(Category)]);
        if (Notes?.Contains('\0') == true)
            yield return new("Invalid notes.", [nameof(Notes)]);
        if (Tags?.Any(t => string.IsNullOrWhiteSpace(t) || t.Length > 64 || t.Any(char.IsControl)) == true)
            yield return new("Tags must contain 1 to 64 printable characters.", [nameof(Tags)]);
        if (ProjectId.HasValue && Unassign)
            yield return new("Choose a project or unassign, not both.", [nameof(ProjectId)]);
        if (this is not UploadRequest && Name == null && Category == null && Notes == null &&
            Tags == null && !ProjectId.HasValue && !Unassign)
            yield return new("Specify at least one change.");
    }
}

public sealed class UploadRequest : AssetFields
{
    [Required] public required IFormFile File { get; init; }
}

public sealed class BulkRequest
{
    [Required, MinLength(1), MaxLength(100)] public required Guid[] Ids { get; init; }
    [Required] public required AssetFields Changes { get; init; }
}
