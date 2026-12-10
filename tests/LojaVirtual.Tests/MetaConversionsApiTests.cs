using System.Net;
using System.Text.Json;
using LojaVirtual.Models;
using LojaVirtual.Services;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace LojaVirtual.Tests;

public sealed class MetaConversionsApiTests
{
    [Fact]
    public async Task Sends_purchase_payload_with_required_web_fields_and_bearer_header()
    {
        var handler = new RecordingHandler(new HttpResponseMessage(HttpStatusCode.OK));
        var service = CreateService(handler);
        var order = CreateOrder();

        await service.SendPurchaseAsync(order);

        Assert.Equal("Bearer secret-token", handler.Authorization);
        Assert.DoesNotContain("access_token", handler.RequestUri?.Query ?? string.Empty);
        Assert.EndsWith("/v26.0/1112626145131794/events", handler.RequestUri?.AbsolutePath);
        using var document = JsonDocument.Parse(handler.Body!);
        var eventData = document.RootElement.GetProperty("data")[0];
        Assert.Equal("Purchase", eventData.GetProperty("event_name").GetString());
        Assert.Equal("angel-order-42", eventData.GetProperty("event_id").GetString());
        Assert.Equal("website", eventData.GetProperty("action_source").GetString());
        Assert.Equal("https://angel.example", eventData.GetProperty("event_source_url").GetString());
        Assert.Equal("Mozilla/5.0", eventData.GetProperty("client_user_agent").GetString());
        Assert.Equal("BRL", eventData.GetProperty("custom_data").GetProperty("currency").GetString());
        Assert.Equal(99.90m, eventData.GetProperty("custom_data").GetProperty("value").GetDecimal());
    }

    [Fact]
    public async Task Disabled_meta_does_not_call_provider()
    {
        var handler = new RecordingHandler(new HttpResponseMessage(HttpStatusCode.OK));
        var service = CreateService(handler, enabled: false);

        await service.SendPurchaseAsync(CreateOrder());

        Assert.Equal(0, handler.CallCount);
    }

    [Fact]
    public async Task Provider_failure_is_reported_as_retryable_meta_exception()
    {
        var handler = new RecordingHandler(new HttpResponseMessage(HttpStatusCode.BadGateway));
        var service = CreateService(handler);

        await Assert.ThrowsAsync<MetaConversionsApiException>(() => service.SendPurchaseAsync(CreateOrder()));
    }

    private static MetaConversionsApi CreateService(RecordingHandler handler, bool enabled = true) =>
        new(
            new HttpClient(handler),
            Options.Create(new MetaConversionsApiOptions
            {
                Enabled = enabled,
                PixelId = "1112626145131794",
                AccessToken = "secret-token",
                GraphVersion = "v26.0",
                EventSourceUrl = "https://angel.example"
            }),
            NullLogger<MetaConversionsApi>.Instance,
            new ConfigurationBuilder().Build());

    private static Order CreateOrder()
    {
        var order = new Order
        {
            Id = 42,
            Email = "cliente@example.com",
            Phone = "31999999999",
            Total = 99.90m,
            MarketingUserAgent = "Mozilla/5.0"
        };
        order.Items.Add(new OrderItem
        {
            ProductId = 7,
            Quantity = 2,
            UnitPrice = 49.95m
        });
        return order;
    }

    private sealed class RecordingHandler(HttpResponseMessage response) : HttpMessageHandler
    {
        public int CallCount { get; private set; }
        public string? Authorization { get; private set; }
        public Uri? RequestUri { get; private set; }
        public string? Body { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            CallCount++;
            Authorization = request.Headers.Authorization?.ToString();
            RequestUri = request.RequestUri;
            Body = await request.Content!.ReadAsStringAsync(cancellationToken);
            return response;
        }
    }
}
