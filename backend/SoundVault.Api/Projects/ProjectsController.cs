using Microsoft.AspNetCore.Mvc;

namespace SoundVault.Api.Projects;

[ApiController]
[Route("api/projects")]
public sealed class ProjectsController(ProjectStore store) : ControllerBase
{
    /// <summary>List in-memory projects in name order.</summary>
    [HttpGet]
    public Project[] List() => store.List();

    /// <summary>Get a project by its stable identifier.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<Project>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    public ActionResult<Project> Get(Guid id) =>
        store.Find(id) is { } project ? project : NotFound();

    /// <summary>Create a project with a unique, case-insensitive name.</summary>
    [HttpPost]
    [ProducesResponseType<Project>(201)]
    [ProducesResponseType<ValidationProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(409)]
    public ActionResult<Project> Create(ProjectRequest request)
    {
        try
        {
            var project = store.Create(request.Name);
            return CreatedAtAction(nameof(Get), new { id = project.Id }, project);
        }
        catch (DuplicateProjectException) { return NameConflict(); }
    }

    /// <summary>Rename a project without changing its ID or creation date.</summary>
    [HttpPatch("{id:guid}")]
    [ProducesResponseType<Project>(200)]
    [ProducesResponseType<ValidationProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(404)]
    [ProducesResponseType<ProblemDetails>(409)]
    public ActionResult<Project> Rename(Guid id, ProjectRequest request)
    {
        try
        {
            return store.Rename(id, request.Name) is { } project ? project : NotFound();
        }
        catch (DuplicateProjectException) { return NameConflict(); }
    }

    /// <summary>Remove one server project. Browser libraries are never modified.</summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType<ProblemDetails>(404)]
    public IActionResult Delete(Guid id) => store.Delete(id) ? NoContent() : NotFound();

    private ObjectResult NameConflict() =>
        Problem(statusCode: 409, title: "A project with this name already exists.");
}
