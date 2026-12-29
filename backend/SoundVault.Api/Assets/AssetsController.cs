using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SoundVault.Api.Data;

namespace SoundVault.Api.Assets;

[Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner,Editor,Viewer")]
[ApiController]
[Route("api/assets")]
public sealed class AssetsController(SoundVaultDb db, AssetService service, AudioFiles files, StorageLimit limit) : ControllerBase
{
    /// <summary>Search asset metadata with optional category, tag and project filters.</summary>
    [HttpGet]
    public Task<AssetPage> List([FromQuery] AssetQuery query, CancellationToken ct) =>
        service.SearchAsync(query, ct);

    /// <summary>Get asset metadata without its audio bytes.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<AssetResponse>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<ActionResult<AssetResponse>> Get(Guid id, CancellationToken ct)
    {
        var asset = await db.Assets.AsNoTracking().Include(a => a.Tags).SingleOrDefaultAsync(a => a.Id == id, ct);
        return asset == null ? NotFound() : AssetResponse.From(asset);
    }

    /// <summary>Upload one WAV or MP3, up to 25 MiB, with optional metadata.</summary>
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner,Editor")]
    [Microsoft.AspNetCore.RateLimiting.EnableRateLimiting("upload")]
    [HttpPost]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(AudioFiles.MaxBytes + 1024 * 1024)]
    [ProducesResponseType<AssetResponse>(201)]
    [ProducesResponseType<ValidationProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(413)]
    [ProducesResponseType<ProblemDetails>(415)]
    public async Task<ActionResult<AssetResponse>> Upload([FromForm] UploadRequest input, CancellationToken ct)
    {
        var file = input.File;
        if (file.Length > AudioFiles.MaxBytes) return Problem(statusCode: 413, title: "Maximum file size is 25 MiB.");
        if (file.Length == 0 || file.FileName.Length > 255 || file.FileName.Any(char.IsControl) ||
            file.FileName.IndexOfAny(['/', '\\']) >= 0 || string.IsNullOrWhiteSpace(Path.GetFileNameWithoutExtension(file.FileName)))
            return Problem(statusCode: 400, title: "Supply a non-empty file with a valid filename.");

        var type = await AudioFiles.DetectAsync(file, ct);
        if (type == null) return Problem(statusCode: 415, title: "Expected a WAV or MP3 with a matching header.");
        if (!await ProjectExists(input, ct)) return UnknownProject();

        var asset = new AudioAsset
        {
            Name = Path.GetFileNameWithoutExtension(file.FileName).Trim(),
            FileName = file.FileName, ContentType = type, SizeBytes = file.Length
        };
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Serialize quota checks across API processes until the file and row commit.
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(903001)", ct);
        if (file.Length > limit.Bytes - await StorageLimit.UsedAsync(db, ct))
            return Problem(statusCode: 409, title: "Shared storage quota exceeded.");
        db.Assets.Add(asset);
        await service.ApplyAsync([asset], input, ct);
        // A failed copy aborts the transaction. Never remove bytes after an ambiguous commit.
        await files.WriteAsync(asset.Id, file, ct);
        await tx.CommitAsync(CancellationToken.None);
        return CreatedAtAction(nameof(Get), new { id = asset.Id }, AssetResponse.From(asset));
    }

    /// <summary>Stream audio with HTTP byte-range support for seeking.</summary>
    [HttpGet("{id:guid}/download")]
    [HttpGet("{id:guid}/audio")]
    [ProducesResponseType<FileStreamResult>(200, "audio/wav", "audio/mpeg")]
    [ProducesResponseType(206)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<IActionResult> Audio(Guid id, CancellationToken ct)
    {
        var clip = await db.Assets.Where(a => a.Id == id).Select(a => new { a.ContentType, a.FileName }).SingleOrDefaultAsync(ct);
        if (clip == null) return NotFound();
        try
        {
            Response.Headers.XContentTypeOptions = "nosniff";
            var download = Request.Path.Value!.TrimEnd('/').EndsWith("/download", StringComparison.OrdinalIgnoreCase);
            return File(files.Open(id), clip.ContentType, download ? clip.FileName : null, enableRangeProcessing: true);
        }
        catch (IOException ex) when (ex is FileNotFoundException or DirectoryNotFoundException)
        {
            return Problem(statusCode: 404, title: "Audio file unavailable.");
        }
    }

    /// <summary>Update supplied fields. Use unassign to clear a project and an empty array to clear tags.</summary>
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner,Editor")]
    [HttpPatch("{id:guid}")]
    [ProducesResponseType<AssetResponse>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<IActionResult> Edit(Guid id, AssetFields changes, CancellationToken ct) =>
        await Update([id], changes, false, ct);

    /// <summary>Apply the same metadata changes to up to 100 assets atomically.</summary>
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner,Editor")]
    [HttpPatch("bulk")]
    [ProducesResponseType<AssetResponse[]>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<IActionResult> Bulk(BulkRequest request, CancellationToken ct) =>
        await Update(request.Ids.Distinct().ToArray(), request.Changes, true, ct);

    private async Task<IActionResult> Update(Guid[] ids, AssetFields changes, bool bulk, CancellationToken ct)
    {
        if (!await ProjectExists(changes, ct)) return UnknownProject();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var assets = await db.Assets.Include(a => a.Tags).Where(a => ids.Contains(a.Id)).ToArrayAsync(ct);
        if (assets.Length != ids.Length) return NotFound();
        await service.ApplyAsync(assets, changes, ct);
        await tx.CommitAsync(ct);
        return bulk ? Ok(assets.Select(AssetResponse.From).ToArray()) : Ok(AssetResponse.From(assets[0]));
    }

    /// <summary>Delete the database record before removing its server-owned file.</summary>
    [Microsoft.AspNetCore.Authorization.Authorize(Roles = "Owner")]
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        if (await db.Assets.Where(a => a.Id == id).ExecuteDeleteAsync(ct) == 0) return NotFound();
        files.Remove(id);
        return NoContent();
    }

    private Task<bool> ProjectExists(AssetFields fields, CancellationToken ct) =>
        fields.ProjectId is Guid id ? db.Projects.AnyAsync(p => p.Id == id, ct) : Task.FromResult(true);

    private ObjectResult UnknownProject() => Problem(statusCode: 400, title: "Project does not exist.");
}
