using System.ComponentModel.DataAnnotations;

namespace LojaVirtual.Models;

public class AnnouncementBanner
{
    public int Id { get; set; }

    public bool IsActive { get; set; }

    [Required, MaxLength(180)]
    public string Message { get; set; } = string.Empty;

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
