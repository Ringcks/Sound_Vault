using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using SoundVault.Api.Data;
using Xunit;

namespace SoundVault.Tests;

public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("SOUNDVAULT_TEST_POSTGRES")))
            Skip = "Set SOUNDVAULT_TEST_POSTGRES to a local disposable PostgreSQL instance.";
    }
}

// The test connection selects a local server only. Never use its configured database for fixtures.
public sealed class PostgresFixture : IAsyncLifetime
{
    private readonly string database = "sv_test_" + Guid.NewGuid().ToString("N");
    private string? admin;
    private string connection = "";
    public string Root { get; } = Directory.CreateTempSubdirectory("sv-audio-").FullName;

    public Task InitializeAsync() => CreateAsync(false);

    public async Task CreateAsync(bool legacy)
    {
        var setting = Environment.GetEnvironmentVariable("SOUNDVAULT_TEST_POSTGRES");
        if (string.IsNullOrWhiteSpace(setting)) return;
        var options = new NpgsqlConnectionStringBuilder(setting) { Database = "postgres", Pooling = false };
        if (options.Host is not ("localhost" or "127.0.0.1"))
            throw new InvalidOperationException("Use a loopback PostgreSQL test server.");
        await using var server = new NpgsqlConnection(options.ConnectionString);
        await server.OpenAsync();
        await using var create = new NpgsqlCommand($"CREATE DATABASE {database}", server);
        await create.ExecuteNonQueryAsync();
        admin = options.ConnectionString;
        options.Database = database;
        connection = options.ConnectionString;
        await using var db = new SoundVaultDb(new DbContextOptionsBuilder<SoundVaultDb>()
            .UseNpgsql(connection).Options);
        if (legacy) await db.Database.MigrateAsync("20261228084221_InitialLibrary");
        else await db.Database.MigrateAsync();
    }

    public WebApplicationFactory<Program> Start(string? root = null, bool realAuth = false, long? quota = null) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:SoundVault", connection);
            if (!realAuth) builder.UseFixtureOwner();
            if (quota != null) builder.UseSetting("StorageQuotaBytes", quota.ToString());
            builder.UseSetting("AudioRoot", root ?? Root);
            builder.UseSetting("FrontendOrigin", "http://127.0.0.1:3217");
        });

    public async Task DisposeAsync()
    {
        if (admin != null)
        {
            await using var server = new NpgsqlConnection(admin);
            await server.OpenAsync();
            await using var drop = new NpgsqlCommand($"DROP DATABASE {database}", server);
            await drop.ExecuteNonQueryAsync();
        }
        Directory.Delete(Root, recursive: true);
    }
}
