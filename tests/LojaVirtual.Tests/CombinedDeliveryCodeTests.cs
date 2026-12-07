using LojaVirtual.Data;
using LojaVirtual.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace LojaVirtual.Tests;

public sealed class CombinedDeliveryCodeTests
{
    [Fact]
    public async Task Code_is_valid_only_for_normalized_customer_and_can_be_reserved_once()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        var service = new CombinedDeliveryCodeService(context);
        var created = await service.CreateAsync(" cliente@example.com ", TimeSpan.FromDays(7));

        Assert.True((await service.ValidateAsync(created.PlaintextCode.ToLowerInvariant(), "CLIENTE@EXAMPLE.COM")).IsValid);
        Assert.Equal("combined_delivery_email_mismatch", (await service.ValidateAsync(created.PlaintextCode, "other@example.com")).ErrorCode);
        Assert.Equal("combined_delivery_invalid", (await service.ValidateAsync("AAAA-BBBB-CCCC", "cliente@example.com")).ErrorCode);

        Assert.True((await service.ReserveAsync(created.PlaintextCode, "cliente@example.com")).IsValid);
        await context.SaveChangesAsync();
        Assert.Equal("combined_delivery_reserved", (await service.ValidateAsync(created.PlaintextCode, "cliente@example.com")).ErrorCode);
        Assert.False((await service.ReserveAsync(created.PlaintextCode, "cliente@example.com")).IsValid);
    }

    [Fact]
    public async Task Expired_and_revoked_codes_are_not_usable_and_used_codes_cannot_be_reused()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        var service = new CombinedDeliveryCodeService(context);

        var expired = await service.CreateAsync("cliente@example.com", TimeSpan.FromDays(-1));
        Assert.Equal("combined_delivery_expired", (await service.ValidateAsync(expired.PlaintextCode, "cliente@example.com")).ErrorCode);

        var revoked = await service.CreateAsync("cliente@example.com", TimeSpan.FromDays(7));
        revoked.Entity.RevokedAtUtc = DateTime.UtcNow;
        await context.SaveChangesAsync();
        Assert.Equal("combined_delivery_revoked", (await service.ValidateAsync(revoked.PlaintextCode, "cliente@example.com")).ErrorCode);

        var used = await service.CreateAsync("cliente@example.com", TimeSpan.FromDays(7));
        used.Entity.UsedAtUtc = DateTime.UtcNow;
        await context.SaveChangesAsync();
        Assert.Equal("combined_delivery_used", (await service.ValidateAsync(used.PlaintextCode, "cliente@example.com")).ErrorCode);
    }

    private static AppDbContext CreateContext(SqliteConnection connection)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options;
        var context = new AppDbContext(options);
        context.Database.EnsureCreated();
        return context;
    }
}
