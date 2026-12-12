namespace LojaVirtual.Services;

public static class ShippingFreePolicy
{
    public const decimal MinimumSubtotal = 150m;

    public static bool IsFree(decimal subtotal) => subtotal >= MinimumSubtotal;

    public static decimal Apply(decimal subtotal, decimal quotedShippingCost) =>
        IsFree(subtotal) ? 0m : quotedShippingCost;
}
