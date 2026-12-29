using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Hosting;
using SoundVault.Api.Projects;
using Xunit;

namespace SoundVault.Tests;

public sealed class ProjectTests
{
    private static WebApplicationFactory<Program> MemoryApp() =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseFixtureOwner();
            builder.UseSetting("ConnectionStrings:SoundVault", "");
            builder.UseSetting("FrontendOrigin", "http://localhost:3000");
        });

    [Fact]
    public async Task AudioRequiresPersistentStorage()
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.GetAsync("/api/assets")).StatusCode);
    }

    private const string Url = "/api/projects";

    [Fact]
    public async Task ForeignBrowserOriginCannotCreateProjects()
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, Url)
        {
            Content = JsonContent.Create(new { name = "Blocked" })
        };
        request.Headers.Add("Origin", "https://example.invalid");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.SendAsync(request)).StatusCode);
        Assert.Empty((await client.GetFromJsonAsync<Project[]>(Url))!);
    }

    [Theory]
    [InlineData("http://localhost:3000", true)]
    [InlineData("https://example.invalid", false)]
    public async Task PreflightOnlyAllowsConfiguredFrontend(string origin, bool allowed)
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        using var request = new HttpRequestMessage(HttpMethod.Options, Url);
        request.Headers.Add("Origin", origin);
        request.Headers.Add("Access-Control-Request-Method", "POST");
        var result = await client.SendAsync(request);
        Assert.Equal(allowed, result.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task MalformedJsonReturnsBadRequest()
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        using var body = new StringContent("{", System.Text.Encoding.UTF8, "application/json");
        var response = await client.PostAsync(Url, body);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public void StoreKeepsSnapshotsAndSortsNames()
    {
        var store = new ProjectStore();
        var old = store.Create("Rain");
        store.Create("Arcade");
        var snapshot = store.List();
        store.Rename(old.Id, "Ambient");
        Assert.Equal(["Arcade", "Rain"], snapshot.Select(p => p.Name));
        Assert.Equal("Ambient", store.Find(old.Id)?.Name);
    }

    [Fact]
    public async Task CreateReadRenameDeleteRoundTrip()
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        var created = await client.PostAsJsonAsync(Url, new { name = "  Forest " });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var project = await created.Content.ReadFromJsonAsync<Project>();
        Assert.NotNull(project);
        Assert.Equal("Forest", project.Name);
        var location = created.Headers.Location;
        Assert.Equal($"{Url}/{project.Id}", location?.AbsolutePath);
        Assert.Equal(project, await client.GetFromJsonAsync<Project>(location));
        var response = await client.PatchAsJsonAsync(location, new { name = "Wind" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var renamed = await response.Content.ReadFromJsonAsync<Project>();
        Assert.NotNull(renamed);
        Assert.Equal(project.Id, renamed.Id);
        Assert.Equal(project.CreatedAt, renamed.CreatedAt);
        Assert.True(renamed.UpdatedAt >= project.UpdatedAt);
        Assert.Equal("Wind", renamed.Name);
        Assert.Equal(renamed, Assert.Single((await client.GetFromJsonAsync<Project[]>(Url))!));
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync(location)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync(location)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync(location)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PatchAsJsonAsync(location, new { name = "Missing" })).StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("   ")]
    [InlineData(" unassigned ")]
    [InlineData("two\nlines")]
    public async Task InvalidNamesReturnValidationDetails(string? name)
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        var response = await client.PostAsJsonAsync(Url, new { name });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(problem.GetProperty("errors").EnumerateObject().Any());
        Assert.Empty((await client.GetFromJsonAsync<Project[]>(Url))!);
    }

    [Fact]
    public async Task InvalidOrConflictingRenameDoesNotMutateProject()
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        var created = await client.PostAsJsonAsync(Url, new { name = "Room" });
        var location = created.Headers.Location;
        var other = await client.PostAsJsonAsync(Url, new { name = "Outside" });
        other.EnsureSuccessStatusCode();
        var invalid = await client.PatchAsJsonAsync(location, new { name = new string('a', 101) });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
        var conflict = await client.PatchAsJsonAsync(location, new { name = " outside " });
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);
        Assert.Equal("Room", (await client.GetFromJsonAsync<Project>(location))?.Name);
    }

    [Fact]
    public async Task SimultaneousCreatesHaveOneWinner()
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        var results = await Task.WhenAll(client.PostAsJsonAsync(Url, new { name = "Hall" }),
            client.PostAsJsonAsync(Url, new { name = " HALL " }));
        Assert.Single(results, r => r.StatusCode == HttpStatusCode.Created);
        Assert.Single(results, r => r.StatusCode == HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task OpenApiDescribesAllOperations()
    {
        using var app = MemoryApp();
        using var client = app.WorkspaceClient();
        var spec = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json");
        var paths = spec.GetProperty("paths");
        var collection = paths.GetProperty(Url);
        var item = paths.GetProperty(Url + "/{id}");
        Assert.True(collection.TryGetProperty("get", out _));
        Assert.True(collection.GetProperty("post").GetProperty("responses").TryGetProperty("201", out _));
        Assert.True(item.TryGetProperty("get", out _));
        Assert.True(item.GetProperty("patch").GetProperty("responses").TryGetProperty("409", out _));
        Assert.True(item.GetProperty("delete").GetProperty("responses").TryGetProperty("204", out _));
    }
}
