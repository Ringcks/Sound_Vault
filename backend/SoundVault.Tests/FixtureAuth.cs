using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace SoundVault.Tests;

// Only the original controller regression fixtures substitute an authenticated owner.
internal sealed class FixtureAuth(IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger, UrlEncoder encoder) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var identity = new ClaimsIdentity([new Claim(ClaimTypes.Role, "Owner"), new Claim(ClaimTypes.Name, "fixture")], Scheme.Name);
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name)));
    }
}

internal static class FixtureExtensions
{
    public static void UseFixtureOwner(this IWebHostBuilder builder) =>
        builder.ConfigureTestServices(s => s.AddAuthentication("fixture")
            .AddScheme<AuthenticationSchemeOptions, FixtureAuth>("fixture", _ => { }));

    public static HttpClient WorkspaceClient(this WebApplicationFactory<Program> app)
    {
        var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-SoundVault", "1");
        return client;
    }
}
