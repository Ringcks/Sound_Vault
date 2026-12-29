using Microsoft.AspNetCore.Mvc;

namespace SoundVault.Api.Projects;

[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner,Editor,Viewer")]
[ApiController]
[Route("api/projects")]
public sealed class ProjectsController(IProjectStore store) : ControllerBase
{
    /// <summary>List projects in name order.</summary>
    [HttpGet]
    public Task<Project[]> List() => store.ListAsync();

    /// <summary>Get a project by its stable identifier.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<Project>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<ActionResult<Project>> Get(Guid id) =>
        await store.FindAsync(id) is { } project ? project : NotFound();

    /// <summary>Create a project with a unique, case-insensitive name.</summary>
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner,Editor")]
    [HttpPost]
    [ProducesResponseType<Project>(201)]
    [ProducesResponseType<ValidationProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(409)]
    public async Task<ActionResult<Project>> Create(ProjectRequest request)
    {
        try
        {
            var project = await store.CreateAsync(request.Name);
            return CreatedAtAction(nameof(Get), new { id = project.Id }, project);
        }
        catch (DuplicateProjectException) { return NameConflict(); }
    }

    /// <summary>Rename a project without changing its ID or creation date.</summary>
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner,Editor")]
    [HttpPatch("{id:guid}")]
    [ProducesResponseType<Project>(200)]
    [ProducesResponseType<ValidationProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(404)]
    [ProducesResponseType<ProblemDetails>(409)]
    public async Task<ActionResult<Project>> Rename(Guid id, ProjectRequest request)
    {
        try
        {
            return await store.RenameAsync(id, request.Name) is { } project ? project : NotFound();
        }
        catch (DuplicateProjectException) { return NameConflict(); }
    }

    /// <summary>Remove one server project. Browser libraries are never modified.</summary>
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner")]
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<IActionResult> Delete(Guid id) => await store.DeleteAsync(id) ? NoContent() : NotFound();

    private ObjectResult NameConflict() =>
        Problem(statusCode: 409, title: "A project with this name already exists.");
}
