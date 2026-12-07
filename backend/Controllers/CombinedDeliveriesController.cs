using LojaVirtual.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using LojaVirtual.Data;

namespace LojaVirtual.Controllers;

[Authorize(Policy = "AdminOnly")]
public sealed class CombinedDeliveriesController : Controller
{
    private readonly AppDbContext _context;
    private readonly CombinedDeliveryCodeService _codes;

    public CombinedDeliveriesController(AppDbContext context, CombinedDeliveryCodeService codes)
    {
        _context = context;
        _codes = codes;
    }

    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        var items = await _context.CombinedDeliveryCodes
            .Include(item => item.Order)
            .OrderByDescending(item => item.CreatedAtUtc)
            .AsNoTracking()
            .ToListAsync(cancellationToken);
        ViewBag.GeneratedCode = TempData["GeneratedCode"]?.ToString();
        ViewBag.Items = items.Select(item => new CombinedDeliveryAdminRow(
            item.Id,
            _codes.Reveal(item.ProtectedCode),
            item.CustomerEmailNormalized,
            item.OrderId,
            item.ExpiresAtUtc,
            item.ReservedAtUtc,
            item.UsedAtUtc,
            item.RevokedAtUtc)).ToList();
        return View();
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Create(string email, int validityDays = 7, CancellationToken cancellationToken = default)
    {
        if (!IsValidEmail(email))
        {
            ModelState.AddModelError("email", "Informe um e-mail válido.");
            return RedirectToAction(nameof(Index));
        }

        var (_, plaintextCode) = await _codes.CreateAsync(
            email,
            TimeSpan.FromDays(Math.Clamp(validityDays, 1, 90)),
            cancellationToken);
        TempData["GeneratedCode"] = plaintextCode;
        return RedirectToAction(nameof(Index));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Revoke(long id, CancellationToken cancellationToken)
    {
        var item = await _context.CombinedDeliveryCodes.SingleOrDefaultAsync(code => code.Id == id, cancellationToken);
        if (item is not null && item.UsedAtUtc is null && item.RevokedAtUtc is null)
        {
            item.RevokedAtUtc = DateTime.UtcNow;
            await _context.SaveChangesAsync(cancellationToken);
        }
        return RedirectToAction(nameof(Index));
    }

    private static bool IsValidEmail(string? email)
    {
        try { return !string.IsNullOrWhiteSpace(email) && new System.Net.Mail.MailAddress(email.Trim()).Address.Equals(email.Trim(), StringComparison.OrdinalIgnoreCase); }
        catch (FormatException) { return false; }
    }
}

public sealed record CombinedDeliveryAdminRow(
    long Id,
    string Code,
    string Email,
    int? OrderId,
    DateTime ExpiresAtUtc,
    DateTime? ReservedAtUtc,
    DateTime? UsedAtUtc,
    DateTime? RevokedAtUtc);
