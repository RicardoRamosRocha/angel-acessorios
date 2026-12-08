using LojaVirtual.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace LojaVirtual.Controllers;

[ApiController]
[Route("api/announcement-banner")]
public class ApiAnnouncementBannerController : ControllerBase
{
    private readonly AppDbContext _context;

    public ApiAnnouncementBannerController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<AnnouncementBannerDto>> Get()
    {
        var banner = await _context.AnnouncementBanners
            .AsNoTracking()
            .OrderBy(item => item.Id)
            .Select(item => new AnnouncementBannerDto
            {
                IsActive = item.IsActive,
                Message = item.Message
            })
            .FirstOrDefaultAsync();

        return Ok(banner ?? new AnnouncementBannerDto());
    }

    public sealed class AnnouncementBannerDto
    {
        public bool IsActive { get; set; }
        public string Message { get; set; } = string.Empty;
    }
}
