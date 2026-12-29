using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace SoundVault.Api.Data;

public sealed class StorageErrors : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        var error = exception switch
        {
            DbUpdateConcurrencyException => Results.Problem(statusCode: 409, title: "Record changed. Refresh and retry."),
            DbUpdateException { InnerException: PostgresException { SqlState: PostgresErrorCodes.ForeignKeyViolation } }
                => Results.Problem(statusCode: 409, title: "Related record changed. Refresh and retry."),
            IOException or UnauthorizedAccessException or NpgsqlException or DbUpdateException
                => Results.Problem(statusCode: 503, title: "Storage unavailable. Check the server and refresh."),
            _ => null
        };
        if (error == null) return false;
        await error.ExecuteAsync(context);
        return true;
    }
}
