using System.Diagnostics;
using Xunit;

namespace SoundVault.Tests;

public sealed class BrowserFactAttribute : FactAttribute
{
    public BrowserFactAttribute()
    {
        if (Environment.GetEnvironmentVariable("SOUNDVAULT_FULL_STACK") != "1")
            Skip = "Build Next.js and set SOUNDVAULT_FULL_STACK=1 to run the browser fixture.";
    }
}

public sealed class BrowserTests(PostgresFixture database) : IClassFixture<PostgresFixture>
{
    [BrowserFact]
    public async Task BrowserUsesDisposableLibrary()
    {
        Assert.False(string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("SOUNDVAULT_TEST_POSTGRES")));
        await using var app = database.Start(realAuth: true);
        app.UseKestrel(options => options.Listen(System.Net.IPAddress.Loopback, 5297));
        using var client = app.CreateClient();
        Assert.Equal(5297, client.BaseAddress!.Port);
        await WorkspaceTests.SeedOwner(app);
        using var response = await client.GetAsync("/health");
        response.EnsureSuccessStatusCode();

        var root = Path.GetFullPath("../../../../../", AppContext.BaseDirectory);
        var start = new ProcessStartInfo("node", "node_modules/@playwright/test/cli.js test --reporter=list")
        {
            WorkingDirectory = root,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        start.Environment.Remove("SOUNDVAULT_TEST_POSTGRES");
        start.Environment.Remove("ConnectionStrings__SoundVault");
        start.Environment["SOUNDVAULT_BROWSER_FIXTURE"] = "1";
        using var runner = Process.Start(start)!;
        var output = runner.StandardOutput.ReadToEndAsync();
        var errors = runner.StandardError.ReadToEndAsync();
        await runner.WaitForExitAsync();
        Assert.True(runner.ExitCode == 0, await output + await errors);
    }
}
