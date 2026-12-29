using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using SoundVault.Api.Assets;
using SoundVault.Api.Projects;
using Xunit;

namespace SoundVault.Tests;

public sealed class AssetTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    private const string Url = "/api/assets";
    private const string Projects = "/api/projects";

    internal static byte[] Silence()
    {
        // 100 ms of unsigned 8-bit mono PCM.
        var header = Convert.FromHexString("524946464403000057415645666D74201000000001000100401F0000401F0000010008006461746120030000");
        return [.. header, .. Enumerable.Repeat((byte)128, 800)];
    }

    internal static async Task<HttpResponseMessage> Upload(HttpClient client, string name,
        byte[]? bytes = null, Guid? project = null)
    {
        using var form = new MultipartFormDataContent();
        form.Add(new ByteArrayContent(bytes ?? Silence()), "file", name);
        if (project.HasValue) form.Add(new StringContent(project.ToString()!), "projectId");
        form.Add(new StringContent("Foley"), "category");
        form.Add(new StringContent("wood"), "tags");
        return await client.PostAsync(Url, form);
    }

    private static async Task<AssetResponse> Create(HttpClient client, string name, Guid? project = null)
    {
        var response = await Upload(client, name, project: project);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var asset = await response.Content.ReadFromJsonAsync<AssetResponse>();
        Assert.NotNull(asset);
        Assert.Equal($"{Url}/{asset.Id}", response.Headers.Location?.AbsolutePath);
        return asset;
    }

    [PostgresFact]
    public async Task RestartRetainsMetadataAndRangePlaybackThenDeleteCleansFile()
    {
        AssetResponse asset;
        using (var app = fixture.Start())
        using (var client = app.WorkspaceClient())
            asset = await Create(client, "door.wav");

        using var restarted = fixture.Start();
        using var api = restarted.WorkspaceClient();
        var path = $"{Url}/{asset.Id}";
        var saved = await api.GetFromJsonAsync<AssetResponse>(path);
        Assert.Equal("door.wav", saved?.FileName);
        Assert.Equal(["wood"], saved!.Tags);
        Assert.Equal(Silence(), await api.GetByteArrayAsync(path + "/audio"));
        using var request = new HttpRequestMessage(HttpMethod.Get, path + "/audio");
        request.Headers.Range = new RangeHeaderValue(0, 3);
        var slice = await api.SendAsync(request);
        Assert.Equal(HttpStatusCode.PartialContent, slice.StatusCode);
        Assert.Equal("audio/wav", slice.Content.Headers.ContentType?.MediaType);
        Assert.Equal("RIFF", await slice.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.NoContent, (await api.DeleteAsync(path)).StatusCode);
        Assert.False(File.Exists(Path.Combine(fixture.Root, asset.Id.ToString("N"))));
        Assert.Equal(HttpStatusCode.NotFound, (await api.GetAsync(path + "/audio")).StatusCode);
    }

    [PostgresFact]
    public async Task ProjectRenamesAndDeletionPreserveLinkedAudio()
    {
        using var app = fixture.Start();
        using var client = app.WorkspaceClient();
        var created = await client.PostAsJsonAsync(Projects, new { name = "Forest" });
        var project = (await created.Content.ReadFromJsonAsync<Project>())!;
        Assert.Equal(HttpStatusCode.Conflict, (await client.PostAsJsonAsync(Projects, new { name = " forest " })).StatusCode);
        var asset = await Create(client, "tree.wav", project.Id);
        var location = created.Headers.Location;
        (await client.PatchAsJsonAsync(location, new { name = "Woods" })).EnsureSuccessStatusCode();
        var result = await client.GetFromJsonAsync<AssetPage>($"{Url}?projectId={project.Id}&search=woods");
        Assert.Equal(asset.Id, Assert.Single(result!.Items).Id);
        (await client.DeleteAsync(location)).EnsureSuccessStatusCode();
        var saved = await client.GetFromJsonAsync<AssetResponse>($"{Url}/{asset.Id}");
        Assert.NotNull(saved);
        Assert.Null(saved.ProjectId);
        Assert.Equal(Silence(), await client.GetByteArrayAsync($"{Url}/{asset.Id}/audio"));
    }

    [PostgresFact]
    public async Task BulkEditsAreAtomicAndSearchIsPaged()
    {
        using var app = fixture.Start();
        using var client = app.WorkspaceClient();
        var a = await Create(client, "first.wav");
        var b = await Create(client, "second.wav");
        var changes = new { category = "Impact", tags = new[] { "metal", " metal ", "bright" } };
        var missing = await client.PatchAsJsonAsync(Url + "/bulk", new { ids = new[] { a.Id, Guid.NewGuid() }, changes });
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
        Assert.Equal("Foley", (await client.GetFromJsonAsync<AssetResponse>($"{Url}/{a.Id}"))?.Category);
        var success = await client.PatchAsJsonAsync(Url + "/bulk", new { ids = new[] { a.Id, b.Id }, changes });
        success.EnsureSuccessStatusCode();
        var query = Url + "?search=BRIGHT&category=Impact&tag=metal&pageSize=1";
        var first = await client.GetFromJsonAsync<AssetPage>(query);
        var second = await client.GetFromJsonAsync<AssetPage>(query + "&page=2");
        Assert.Equal(2, first!.Total);
        Assert.NotEqual(Assert.Single(first.Items).Id, Assert.Single(second!.Items).Id);
        Assert.Equal(2, first.Items[0].Tags.Length);
        var update = await client.PatchAsJsonAsync($"{Url}/{a.Id}", new { name = "Bell", tags = Array.Empty<string>() });
        var edited = await update.Content.ReadFromJsonAsync<AssetResponse>();
        Assert.Equal("Bell", edited?.Name);
        Assert.Empty(edited!.Tags);
        Assert.Equal("Impact", edited.Category);
    }

    [PostgresFact]
    public async Task InvalidInputCannotCreateFiles()
    {
        using var app = fixture.Start();
        using var client = app.WorkspaceClient();
        var count = Directory.GetFiles(fixture.Root).Length;
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(client, "empty.wav", [])).StatusCode);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await Upload(client, "fake.mp3")).StatusCode);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await Upload(client, "fake.wav", new byte[100])).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(client, "bad.wav", project: Guid.NewGuid())).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync(Url + "?pageSize=101")).StatusCode);
        Assert.Equal(count, Directory.GetFiles(fixture.Root).Length);
    }

    [PostgresFact]
    public async Task Mp3WithId3HeaderStreamsAndMissingFileDoesNotDeleteMetadata()
    {
        using var app = fixture.Start();
        using var client = app.WorkspaceClient();
        // Empty ID3v2 tag and one synthetic 128 kbps MPEG-1 Layer III frame.
        byte[] frame = [0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0, .. new byte[413]];
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await Upload(client, "short.mp3", frame[..30])).StatusCode);
        var upload = await Upload(client, "clip.MP3", frame);
        Assert.Equal(HttpStatusCode.Created, upload.StatusCode);
        var asset = (await upload.Content.ReadFromJsonAsync<AssetResponse>())!;
        var path = $"{Url}/{asset.Id}";
        var audio = await client.GetAsync(path + "/audio");
        Assert.Equal("audio/mpeg", audio.Content.Headers.ContentType?.MediaType);
        Assert.Equal(frame, await audio.Content.ReadAsByteArrayAsync());
        File.Delete(Path.Combine(fixture.Root, asset.Id.ToString("N")));
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(path + "/audio")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync(path)).StatusCode);
    }

    [PostgresFact]
    public async Task UntrustedBrowserFormCannotUpload()
    {
        using var app = fixture.Start();
        using var client = app.WorkspaceClient();
        client.DefaultRequestHeaders.Add("Origin", "https://example.invalid");
        Assert.Equal(HttpStatusCode.Forbidden, (await Upload(client, "untrusted.wav")).StatusCode);
    }

    [PostgresFact]
    public async Task MetadataValidatesBeforeUpdatingAndSupportsExplicitUnassignment()
    {
        using var app = fixture.Start();
        using var client = app.WorkspaceClient();
        var created = await client.PostAsJsonAsync(Projects, new { name = "Ambience" });
        var project = (await created.Content.ReadFromJsonAsync<Project>())!;
        var asset = await Create(client, "wind.wav", project.Id);
        var path = $"{Url}/{asset.Id}";
        foreach (var invalid in new object[] {
            new { }, new { name = " " }, new { tags = new[] { "  " } },
            new { projectId = project.Id, unassign = true }, new { projectId = Guid.NewGuid() }
        })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PatchAsJsonAsync(path, invalid)).StatusCode);
        var saved = (await client.GetFromJsonAsync<AssetResponse>(path))!;
        Assert.Equal(project.Id, saved.ProjectId);
        Assert.Equal("wind", saved.Name);
        var edit = await client.PatchAsJsonAsync(path, new { unassign = true, notes = "  Test  " });
        var updated = (await edit.Content.ReadFromJsonAsync<AssetResponse>())!;
        Assert.Null(updated.ProjectId);
        Assert.Equal("Test", updated.Notes);
        Assert.Equal(["wood"], updated.Tags);
    }

    [PostgresFact]
    public async Task FileWriteFailureRollsBackMetadata()
    {
        var blocked = Path.Combine(fixture.Root, "not-a-directory");
        await File.WriteAllTextAsync(blocked, "fixture");
        using var app = fixture.Start(blocked);
        using var client = app.WorkspaceClient();
        var failure = await Upload(client, "rollback.wav");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, failure.StatusCode);
        Assert.DoesNotContain(blocked, await failure.Content.ReadAsStringAsync());
        var results = await client.GetFromJsonAsync<AssetPage>(Url + "?search=rollback.wav");
        Assert.Empty(results!.Items);
    }
}
