namespace LojaVirtual.Models;

public sealed class CombinedDeliveryCode
{
    public long Id { get; set; }
    public string CodeHash { get; set; } = string.Empty;
    public string ProtectedCode { get; set; } = string.Empty;
    public string CustomerEmailNormalized { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ReservedAtUtc { get; set; }
    public DateTime? UsedAtUtc { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
    public int? OrderId { get; set; }
    public Order? Order { get; set; }
}
