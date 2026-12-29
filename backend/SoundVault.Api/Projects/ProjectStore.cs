namespace SoundVault.Api.Projects;

// Immutable records let callers read a snapshot after the lock is released.
public sealed class ProjectStore : IProjectStore
{
    private readonly Dictionary<Guid, Project> projects = [];
    private readonly Lock gate = new();

    public Task<Project[]> ListAsync() => Task.FromResult(List());
    public Task<Project?> FindAsync(Guid id) => Task.FromResult(Find(id));
    public Task<Project> CreateAsync(string name) => Task.FromResult(Create(name));
    public Task<Project?> RenameAsync(Guid id, string name) => Task.FromResult(Rename(id, name));
    public Task<bool> DeleteAsync(Guid id) => Task.FromResult(Delete(id));

    public Project[] List()
    {
        lock (gate)
            return projects.Values.OrderBy(p => p.Name, StringComparer.OrdinalIgnoreCase).ToArray();
    }

    public Project? Find(Guid id)
    {
        lock (gate)
            return projects.GetValueOrDefault(id);
    }

    public Project Create(string name)
    {
        lock (gate)
        {
            var normalized = UniqueName(name);
            var now = DateTimeOffset.UtcNow;
            var project = new Project(Guid.NewGuid(), normalized, now, now);
            projects.Add(project.Id, project);
            return project;
        }
    }

    public Project? Rename(Guid id, string name)
    {
        lock (gate)
        {
            if (!projects.TryGetValue(id, out var project)) return null;
            var normalized = UniqueName(name, id);
            if (normalized == project.Name) return project;
            var renamed = project with { Name = normalized, UpdatedAt = DateTimeOffset.UtcNow };
            projects[id] = renamed;
            return renamed;
        }
    }

    public bool Delete(Guid id)
    {
        lock (gate)
            return projects.Remove(id);
    }

    // Check and write under the same lock to prevent concurrent duplicate names.
    private string UniqueName(string name, Guid? except = null)
    {
        var trimmed = name.Trim();
        if (projects.Values.Any(p => p.Id != except && p.Name.Equals(trimmed, StringComparison.OrdinalIgnoreCase)))
            throw new DuplicateProjectException();
        return trimmed;
    }
}

public sealed class DuplicateProjectException : Exception;
