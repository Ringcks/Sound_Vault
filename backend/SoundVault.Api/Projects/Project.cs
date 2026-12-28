using System.ComponentModel.DataAnnotations;

namespace SoundVault.Api.Projects;

public sealed record Project(Guid Id, string Name, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);

public sealed class ProjectRequest : IValidatableObject
{
    [Required, MaxLength(100)]
    public string Name { get; init; } = "";

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (Name.Trim().Equals("Unassigned", StringComparison.OrdinalIgnoreCase))
            yield return new ValidationResult("Unassigned is reserved for assets without a project.", [nameof(Name)]);

        if (Name.Any(char.IsControl))
            yield return new ValidationResult("Project names cannot include control characters.", [nameof(Name)]);
    }
}
