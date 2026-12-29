namespace SoundVault.Api.Projects;

public interface IProjectStore
{
    Task<Project[]> ListAsync();
    Task<Project?> FindAsync(Guid id);
    Task<Project> CreateAsync(string name);
    Task<Project?> RenameAsync(Guid id, string name);
    Task<bool> DeleteAsync(Guid id);
}
