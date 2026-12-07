using System.Security.Cryptography;
using System.Text;
using LojaVirtual.Data;
using LojaVirtual.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.DataProtection;

namespace LojaVirtual.Services;

public sealed record CombinedDeliveryValidation(bool IsValid, string Code, CombinedDeliveryCode? Entity, string? ErrorCode);

public sealed class CombinedDeliveryCodeService
{
    private const int CodeLength = 12;
    private readonly AppDbContext _context;
    private readonly IDataProtector _protector;

    public CombinedDeliveryCodeService(AppDbContext context, IDataProtectionProvider? protectionProvider = null)
    {
        _context = context;
        _protector = (protectionProvider ?? DataProtectionProvider.Create("AngelAcessorios.Tests")).CreateProtector("AngelAcessorios.CombinedDeliveryCode.v1");
    }

    public async Task<(CombinedDeliveryCode Entity, string PlaintextCode)> CreateAsync(
        string email,
        TimeSpan validity,
        CancellationToken cancellationToken = default)
    {
        var plaintext = GenerateCode();
        var entity = new CombinedDeliveryCode
        {
            CodeHash = Hash(NormalizeCode(plaintext)),
            ProtectedCode = _protector.Protect(plaintext),
            CustomerEmailNormalized = NormalizeEmail(email),
            ExpiresAtUtc = DateTime.UtcNow.Add(validity)
        };
        _context.CombinedDeliveryCodes.Add(entity);
        await _context.SaveChangesAsync(cancellationToken);
        return (entity, plaintext);
    }

    public async Task<CombinedDeliveryValidation> ValidateAsync(
        string? code,
        string? email,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(email))
            return new(false, string.Empty, null, "combined_delivery_invalid");

        var normalizedCode = NormalizeCode(code);
        var entity = await _context.CombinedDeliveryCodes
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.CodeHash == Hash(normalizedCode), cancellationToken);
        return IsUsable(entity, email)
            ? new(true, normalizedCode, entity, null)
            : new(false, normalizedCode, entity, GetError(entity));
    }

    public async Task<CombinedDeliveryValidation> ReserveAsync(
        string? code,
        string? email,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(email))
            return new(false, string.Empty, null, "combined_delivery_invalid");

        var normalizedCode = NormalizeCode(code);
        var entity = await _context.CombinedDeliveryCodes
            .SingleOrDefaultAsync(item => item.CodeHash == Hash(normalizedCode), cancellationToken);
        if (!IsUsable(entity, email))
            return new(false, normalizedCode, entity, GetError(entity));

        entity!.ReservedAtUtc = DateTime.UtcNow;
        return new(true, normalizedCode, entity, null);
    }

    public static string NormalizeEmail(string email) => email.Trim().ToUpperInvariant();
    public static string NormalizeCode(string code) => new string(code.Where(char.IsLetterOrDigit).ToArray()).ToUpperInvariant();
    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    public string Reveal(string protectedCode) => _protector.Unprotect(protectedCode);

    private static bool IsUsable(CombinedDeliveryCode? entity, string email) =>
        entity is not null &&
        entity.RevokedAtUtc is null &&
        entity.UsedAtUtc is null &&
        entity.ReservedAtUtc is null &&
        entity.ExpiresAtUtc > DateTime.UtcNow &&
        entity.CustomerEmailNormalized == NormalizeEmail(email);

    private static string GetError(CombinedDeliveryCode? entity) => entity switch
    {
        null => "combined_delivery_invalid",
        _ when entity.RevokedAtUtc is not null => "combined_delivery_revoked",
        _ when entity.UsedAtUtc is not null => "combined_delivery_used",
        _ when entity.ReservedAtUtc is not null => "combined_delivery_reserved",
        _ when entity.ExpiresAtUtc <= DateTime.UtcNow => "combined_delivery_expired",
        _ => "combined_delivery_email_mismatch"
    };

    private static string GenerateCode()
    {
        const string alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        Span<byte> bytes = stackalloc byte[CodeLength];
        RandomNumberGenerator.Fill(bytes);
        var chars = new char[CodeLength];
        for (var index = 0; index < chars.Length; index++) chars[index] = alphabet[bytes[index] % alphabet.Length];
        return $"{new string(chars, 0, 4)}-{new string(chars, 4, 4)}-{new string(chars, 8, 4)}";
    }
}
