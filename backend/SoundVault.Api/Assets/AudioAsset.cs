using SoundVault.Api.Projects;

namespace SoundVault.Api.Assets;

public sealed class AudioAsset
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public required string Name { get; set; }
    public required string FileName { get; init; }
    public required string ContentType { get; init; }
    public long SizeBytes { get; init; }
    public string Category { get; set; } = "Other";
    public string Notes { get; set; } = "";
    public Guid? ProjectId { get; set; }
    public Project? Project { get; set; }
    public List<Tag> Tags { get; } = [];
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class Tag
{
    public required string Name { get; init; }
}
