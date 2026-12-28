using SoundVault.Api.Projects;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddSingleton<ProjectStore>();
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(builder.Configuration["FrontendOrigin"] ?? "http://localhost:3000")
    .WithMethods("GET", "POST", "PATCH", "DELETE")
    .WithHeaders("Content-Type")));

var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
app.MapOpenApi();
app.MapControllers();
app.Run();

// Expose the entry point to WebApplicationFactory in integration tests.
public partial class Program { }
