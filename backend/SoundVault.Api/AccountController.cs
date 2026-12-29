using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using SoundVault.Api.Data;

namespace SoundVault.Api;

public record Credentials([Required, MaxLength(100)] string Name, [Required, MaxLength(256)] string Password);
public record Activation([Required, MaxLength(100)] string Name, [Required, MaxLength(256)] string Password, [Required, MaxLength(2048)] string Code);
public record Invitation([Required, RegularExpression(@"[A-Za-z0-9_.-]{3,60}")] string Name, string Role);

[ApiController, Route("api/account"), Authorize(Roles = "Owner")]
[RequestSizeLimit(8192)]
public sealed class AccountController(UserManager<Member> users, SignInManager<Member> signIn,
    ILogger<AccountController> log) : ControllerBase
{
    [AllowAnonymous, HttpPost("login"), EnableRateLimiting("login")]
    public async Task<IActionResult> Login(Credentials input)
    {
        var user = await users.FindByNameAsync(input.Name);
        if (user == null || user.Revoked || user.PasswordHash == null ||
            !(await signIn.PasswordSignInAsync(user, input.Password, false, true)).Succeeded)
            return Problem(statusCode: 401, title: "Sign-in failed. Check your credentials or try later.");
        return NoContent();
    }

    [AllowAnonymous, HttpPost("activate"), EnableRateLimiting("login")]
    public async Task<IActionResult> Activate(Activation input)
    {
        var user = await users.FindByNameAsync(input.Name);
        if (user == null || user.Revoked || !(await users.ResetPasswordAsync(user, input.Code, input.Password)).Succeeded)
            return Problem(statusCode: 400, title: "Invalid or expired code, or password does not meet requirements.");
        await users.ResetAccessFailedCountAsync(user);
        await users.SetLockoutEndDateAsync(user, null);
        return NoContent();
    }

    [HttpGet("members")]
    public async Task<IActionResult> Members() => Ok(await users.Users.OrderBy(m => m.UserName)
        .Select(m => new { m.Id, name = m.UserName, role = m.Access, m.Revoked, pending = m.PasswordHash == null }).ToListAsync());

    [HttpPost("invite")]
    public async Task<IActionResult> Invite(Invitation input)
    {
        if (input.Role is not ("Viewer" or "Editor")) return BadRequest();
        var user = new Member { UserName = input.Name, Access = input.Role };
        if (!(await users.CreateAsync(user)).Succeeded)
            return Problem(statusCode: 409, title: "Choose another member name.");
        log.LogInformation("Owner invited member {Id} as {Role}", user.Id, user.Access);
        return Ok(new { code = await users.GeneratePasswordResetTokenAsync(user) });
    }

    [HttpPost("{id}/reset")]
    public async Task<IActionResult> Reset(string id)
    {
        var user = await users.FindByIdAsync(id);
        if (user == null || user.Access == "Owner" || user.Revoked) return BadRequest();
        // Suspend old credentials and sessions immediately, including during recovery.
        if (user.PasswordHash != null)
        {
            if (!(await users.RemovePasswordAsync(user)).Succeeded) return Conflict();
        }
        else if (!(await users.UpdateSecurityStampAsync(user)).Succeeded) return Conflict();
        log.LogInformation("Owner issued recovery for {Id}", id);
        return Ok(new { code = await users.GeneratePasswordResetTokenAsync(user) });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Revoke(string id)
    {
        var user = await users.FindByIdAsync(id);
        if (user == null || user.Access == "Owner") return BadRequest();
        user.Revoked = true;
        if (!(await users.UpdateSecurityStampAsync(user)).Succeeded) return Conflict();
        log.LogInformation("Owner revoked member {Id}", id);
        return NoContent();
    }
}

[ApiController, Route("api/account"), Authorize]
public sealed class SessionController(SignInManager<Member> signIn, SoundVaultDb db, StorageLimit limit) : ControllerBase
{
    [HttpGet("session")]
    public async Task<IActionResult> Session(CancellationToken ct) => Ok(new
    {
        name = User.Identity!.Name,
        role = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value,
        used = await StorageLimit.UsedAsync(db, ct),
        quota = limit.Bytes
    });

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await signIn.SignOutAsync();
        return NoContent();
    }
}
