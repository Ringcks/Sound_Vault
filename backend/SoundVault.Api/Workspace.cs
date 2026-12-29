using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SoundVault.Api.Data;
using System.Security.Claims;
using System.Threading.RateLimiting;

namespace SoundVault.Api;

public static class Workspace
{
    public static void AddWorkspace(this WebApplicationBuilder builder)
    {
        var services = builder.Services;
        if (builder.Configuration["KeyDirectory"] is { Length: > 0 } keys)
            services.AddDataProtection().SetApplicationName("SoundVault")
                .PersistKeysToFileSystem(new DirectoryInfo(keys));
        services.AddAuthorization(options =>
            options.FallbackPolicy = options.DefaultPolicy);
        services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
        services.AddIdentityCore<Member>(options =>
        {
            options.Password.RequiredLength = 12;
            options.Lockout.MaxFailedAccessAttempts = 5;
        }).AddEntityFrameworkStores<SoundVaultDb>().AddSignInManager().AddDefaultTokenProviders();
        services.Configure<DataProtectionTokenProviderOptions>(o => o.TokenLifespan = TimeSpan.FromHours(24));
        services.ConfigureApplicationCookie(o =>
        {
            o.Cookie.Name = "sv.session";
            o.Cookie.SameSite = SameSiteMode.Strict;
            var local = builder.Configuration["FrontendOrigin"] is "http://127.0.0.1:3000" or "http://127.0.0.1:3217";
            o.Cookie.SecurePolicy = local || (builder.Environment.IsDevelopment() && builder.Configuration["FrontendOrigin"] == null)
                ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
            o.ExpireTimeSpan = TimeSpan.FromHours(12);
            o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
            o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
            o.Events.OnValidatePrincipal = async c =>
            {
                var signIn = c.HttpContext.RequestServices.GetRequiredService<SignInManager<Member>>();
                var member = await signIn.ValidateSecurityStampAsync(c.Principal);
                if (member is null || member.Revoked || member.PasswordHash is null)
                {
                    c.RejectPrincipal();
                    return;
                }
                var identity = (ClaimsIdentity)c.Principal!.Identity!;
                if (!identity.HasClaim(ClaimTypes.Role, member.Access))
                    identity.AddClaim(new Claim(ClaimTypes.Role, member.Access));
            };
        });
        services.AddRateLimiter(o =>
        {
            o.RejectionStatusCode = 429;
            o.AddPolicy("login", _ => RateLimitPartition.GetFixedWindowLimiter("workspace",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
            o.AddPolicy("upload", ctx => RateLimitPartition.GetConcurrencyLimiter(ctx.User.Identity!.Name ?? "",
                _ => new ConcurrencyLimiterOptions { PermitLimit = 2 }));
        });
    }

    public static void ProtectWorkspace(this WebApplication app)
    {
        app.UseAuthentication();
        app.UseRateLimiter();
        app.UseAuthorization();
        app.Use(async (ctx, next) =>
        {
            ctx.Response.Headers.CacheControl = "private, no-store";
            // Browser forms cannot set this header. Only the configured origin passes preflight.
            if (!HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method)
                && ctx.Request.Headers["X-SoundVault"] != "1")
            {
                ctx.Response.StatusCode = 403;
                return;
            }
            await next(ctx);
        });
    }

    public static async Task BootstrapAsync(IServiceProvider services, bool recover)
    {
        using var scope = services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<Member>>();
        var owner = await users.FindByNameAsync("owner");
        if (owner == null && !recover)
        {
            owner = new Member { UserName = "owner", Access = "Owner" };
            if (!(await users.CreateAsync(owner)).Succeeded) throw new InvalidOperationException("Owner creation failed.");
        }
        if (owner?.Access != "Owner" || (!recover && owner.PasswordHash != null))
            throw new InvalidOperationException("Check owner status. Use --recover-owner for an existing account.");
        Console.WriteLine("Private owner activation code (24 hours):");
        Console.WriteLine(await users.GeneratePasswordResetTokenAsync(owner));
    }
}

public sealed class StorageLimit(IConfiguration configuration)
{
    public long Bytes { get; } = configuration.GetValue("StorageQuotaBytes", 3L * 1024 * 1024 * 1024) is > 0 and var bytes
        ? bytes : throw new InvalidOperationException("StorageQuotaBytes must be positive.");
    public static Task<long> UsedAsync(SoundVaultDb db, CancellationToken ct) =>
        db.Assets.SumAsync(a => a.SizeBytes, ct);
}
