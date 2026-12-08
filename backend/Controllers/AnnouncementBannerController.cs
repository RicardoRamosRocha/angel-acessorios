using LojaVirtual.Data;
using LojaVirtual.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LojaVirtual.Controllers;

[Authorize(Policy = "AdminOnly")]
public class AnnouncementBannerController : Controller
{
    private readonly AppDbContext _context;

    public AnnouncementBannerController(AppDbContext context)
    {
        _context = context;
    }

    public async Task<IActionResult> Index()
    {
        var banner = await GetOrCreateAsync();
        return View(banner);
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Edit(AnnouncementBanner input)
    {
        var banner = await GetOrCreateAsync();
        input.Message = input.Message?.Trim() ?? string.Empty;

        if (string.IsNullOrWhiteSpace(input.Message))
            ModelState.AddModelError(nameof(input.Message), "Informe o texto da faixa.");

        if (!ModelState.IsValid)
        {
            input.Id = banner.Id;
            return View("Index", input);
        }

        banner.IsActive = input.IsActive;
        banner.Message = input.Message;
        banner.UpdatedAtUtc = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        TempData["SuccessMessage"] = "Faixa atualizada. A alteração já está disponível na vitrine.";
        return RedirectToAction(nameof(Index));
    }

    private async Task<AnnouncementBanner> GetOrCreateAsync()
    {
        var banner = await _context.AnnouncementBanners.OrderBy(item => item.Id).FirstOrDefaultAsync();
        if (banner is not null) return banner;

        banner = new AnnouncementBanner
        {
            IsActive = false,
            Message = "Detalhes escolhidos para acompanhar os seus momentos."
        };
        _context.AnnouncementBanners.Add(banner);
        await _context.SaveChangesAsync();
        return banner;
    }
}
