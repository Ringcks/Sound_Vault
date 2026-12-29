using Microsoft.EntityFrameworkCore;
using SoundVault.Api.Assets;
using SoundVault.Api.Data;
using SoundVault.Api.Projects;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<StorageErrors>();
var connection = builder.Configuration.GetConnectionString("SoundVault");
var persistent = !string.IsNullOrWhiteSpace(connection);
if (persistent)
{
    builder.Services.AddDbContext<SoundVaultDb>(options => options.UseNpgsql(connection));
    builder.Services.AddScoped<IProjectStore, PostgresProjectStore>();
    builder.Services.AddScoped<AssetService>();
    builder.Services.AddSingleton<AudioFiles>();
}
else
{
    builder.Services.AddSingleton<IProjectStore, ProjectStore>();
}
var frontendOrigin = builder.Configuration["FrontendOrigin"] ?? "http://localhost:3000";
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(frontendOrigin)
    .WithMethods("GET", "POST", "PATCH", "DELETE")
    .WithHeaders("Content-Type")));

var app = builder.Build();
if (args.Contains("--migrate"))
{
    if (!persistent) throw new InvalidOperationException("Set ConnectionStrings__SoundVault before migrating.");
    using var scope = app.Services.CreateScope();
    await scope.ServiceProvider.GetRequiredService<SoundVaultDb>().Database.MigrateAsync();
    return;
}
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
// Browsers can submit multipart forms cross-origin without a CORS preflight.
app.Use(async (context, next) =>
{
    if (HttpMethods.IsPost(context.Request.Method) && context.Request.HasFormContentType &&
        context.Request.Headers.TryGetValue("Origin", out var origin) &&
        origin != frontendOrigin)
    {
        context.Response.StatusCode = 403;
        return;
    }
    await next(context);
});
if (!persistent)
{
    app.Use(async (context, next) =>
    {
        if (context.Request.Path.StartsWithSegments("/api/assets"))
        {
            await Results.Problem(statusCode: 503, title: "Configure PostgreSQL to enable audio assets.")
                .ExecuteAsync(context);
            return;
        }
        await next(context);
    });
}
app.MapOpenApi();
app.MapControllers();
app.Run();

// Expose the entry point to WebApplicationFactory in integration tests.
public partial class Program { }
