using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore;
using SoundVault.Api.Assets;
using SoundVault.Api.Data;
using Xunit;

namespace SoundVault.Tests;

public sealed class WorkspaceTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    internal const string Password = "Test-only!Audio42";
    private const string Account = "/api/account/";

    internal static async Task SeedOwner(WebApplicationFactory<Program> app)
    {
        using var scope = app.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<Member>>();
        if (await users.FindByNameAsync("owner") == null)
            Assert.True((await users.CreateAsync(new Member { UserName = "owner", Access = "Owner" }, Password)).Succeeded);
    }

    internal static async Task<HttpClient> Login(WebApplicationFactory<Program> app, string name = "owner")
    {
        var client = app.WorkspaceClient();
        (await client.PostAsJsonAsync(Account + "login", new { name, password = Password })).EnsureSuccessStatusCode();
        return client;
    }

    private static async Task<HttpClient> Join(WebApplicationFactory<Program> app, HttpClient owner, string role)
    {
        var name = role + Guid.NewGuid().ToString("N");
        var invite = await owner.PostAsJsonAsync(Account + "invite", new { name, role });
        var code = (await invite.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString();
        using var guest = app.WorkspaceClient();
        var activation = new { name, code, password = Password };
        (await guest.PostAsJsonAsync(Account + "activate", activation)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await guest.PostAsJsonAsync(Account + "activate", activation)).StatusCode);
        return await Login(app, name);
    }

    [PostgresFact]
    public async Task ExistingLibrarySurvivesUpgradeAndOwnerActivation()
    {
        var legacy = new PostgresFixture();
        try
        {
            await legacy.CreateAsync(true);
            Guid id;
            await using (var original = legacy.Start())
            {
                using var client = original.WorkspaceClient();
                var project = await client.PostAsJsonAsync("/api/projects", new { name = "Pre-upgrade" });
                var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
                var upload = await AssetTests.Upload(client, "before.wav", project: projectId);
                id = (await upload.Content.ReadFromJsonAsync<AssetResponse>())!.Id;
            }
            await using var upgraded = legacy.Start(realAuth: true, quota: 1);
            using var scope = upgraded.Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<SoundVaultDb>().Database.MigrateAsync();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<Member>>();
            var owner = new Member { UserName = "owner", Access = "Owner" };
            Assert.True((await users.CreateAsync(owner)).Succeeded);
            var code = await users.GeneratePasswordResetTokenAsync(owner);
            using var guest = upgraded.WorkspaceClient();
            (await guest.PostAsJsonAsync(Account + "activate", new { name = "owner", code, password = Password })).EnsureSuccessStatusCode();
            using var signedIn = await Login(upgraded);
            var list = await signedIn.GetStringAsync("/api/assets?search=Pre-upgrade");
            Assert.Contains("before.wav", list);
            Assert.Contains("wood", list);
            Assert.Equal(AssetTests.Silence(), await signedIn.GetByteArrayAsync($"/api/assets/{id}/download"));
            Assert.Equal(HttpStatusCode.Conflict, (await AssetTests.Upload(signedIn, "overflow.wav")).StatusCode);
        }
        finally { await legacy.DisposeAsync(); }
    }

    [PostgresFact]
    public async Task PrivateByDefaultAndForgeryRejected()
    {
        await using var app = fixture.Start(realAuth: true);
        using var guest = app.CreateClient();
        foreach (var path in new[] { "projects", "assets", "account/members", $"assets/{Guid.NewGuid()}/download", $"assets/{Guid.NewGuid()}/audio" })
            Assert.Equal(HttpStatusCode.Unauthorized, (await guest.GetAsync("/api/" + path)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await guest.PostAsJsonAsync(Account + "login", new { })).StatusCode);
        guest.DefaultRequestHeaders.Add("X-SoundVault", "1");
        Assert.Equal(HttpStatusCode.Unauthorized, (await guest.PostAsJsonAsync(Account + "login", new { name = "guest", password = Password })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await guest.PostAsJsonAsync(Account + "invite", new { })).StatusCode);
    }

    [PostgresFact]
    public async Task RolesDownloadsQuotaAndRevocation()
    {
        await using var app = fixture.Start(realAuth: true, quota: 844);
        await SeedOwner(app);
        using var owner = await Login(app);
        using var viewer = await Join(app, owner, "Viewer");
        using var editor = await Join(app, owner, "Editor");
        Assert.Equal(HttpStatusCode.Forbidden, (await viewer.PostAsJsonAsync("/api/projects", new { name = "Hidden" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await AssetTests.Upload(viewer, "denied.wav")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await editor.GetAsync(Account + "members")).StatusCode);
        (await editor.PostAsJsonAsync("/api/projects", new { name = "Team" })).EnsureSuccessStatusCode();
        var bad = AssetTests.Silence();
        bad[22] = 0;
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await AssetTests.Upload(editor, "bad.wav", bad)).StatusCode);
        var results = await Task.WhenAll(AssetTests.Upload(editor, "one.wav"), AssetTests.Upload(editor, "two.wav"));
        Assert.Single(results, r => r.StatusCode == HttpStatusCode.Conflict);
        var created = Assert.Single(results, r => r.StatusCode == HttpStatusCode.Created);
        var asset = await created.Content.ReadFromJsonAsync<AssetResponse>();
        var path = "/api/assets/" + asset!.Id;
        var download = await viewer.GetAsync(path + "/download");
        Assert.Equal("attachment", download.Content.Headers.ContentDisposition?.DispositionType);
        Assert.Equal(AssetTests.Silence(), await download.Content.ReadAsByteArrayAsync());
        Assert.Equal(HttpStatusCode.Forbidden, (await viewer.PatchAsJsonAsync(path, new { name = "blocked" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await editor.DeleteAsync(path)).StatusCode);
        var members = await owner.GetFromJsonAsync<JsonElement[]>(Account + "members");
        var id = members!.Single(m => m.GetProperty("role").GetString() == "Viewer").GetProperty("id").GetString();
        (await owner.DeleteAsync(Account + id)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await viewer.GetAsync(path + "/audio")).StatusCode);
        (await owner.DeleteAsync(path)).EnsureSuccessStatusCode();
        var editorId = members!.Single(m => m.GetProperty("role").GetString() == "Editor").GetProperty("id").GetString();
        var reset = await owner.PostAsync(Account + editorId + "/reset", null);
        reset.EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await editor.GetAsync("/api/assets")).StatusCode);
        var editorName = members!.Single(m => m.GetProperty("role").GetString() == "Editor").GetProperty("name").GetString();
        var credentials = new { name = editorName, password = Password };
        Assert.Equal(HttpStatusCode.Unauthorized, (await editor.PostAsJsonAsync(Account + "login", credentials)).StatusCode);
        var code = (await reset.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString();
        (await editor.PostAsJsonAsync(Account + "activate", new { name = editorName, password = Password, code })).EnsureSuccessStatusCode();
        (await editor.PostAsJsonAsync(Account + "login", credentials)).EnsureSuccessStatusCode();
        (await editor.PostAsync(Account + "logout", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized, (await editor.GetAsync("/api/assets")).StatusCode);
    }
}
