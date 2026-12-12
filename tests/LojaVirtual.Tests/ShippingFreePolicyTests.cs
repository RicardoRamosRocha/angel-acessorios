using LojaVirtual.Services;
using Xunit;

namespace LojaVirtual.Tests;

public sealed class ShippingFreePolicyTests
{
    [Theory]
    [InlineData(149.99, false, 25)]
    [InlineData(150, true, 25)]
    [InlineData(150.01, true, 25)]
    public void Applies_the_free_shipping_threshold(decimal subtotal, bool expectedFree, decimal quotedShipping)
    {
        Assert.Equal(expectedFree, ShippingFreePolicy.IsFree(subtotal));
        Assert.Equal(expectedFree ? 0m : quotedShipping, ShippingFreePolicy.Apply(subtotal, quotedShipping));
    }
}
