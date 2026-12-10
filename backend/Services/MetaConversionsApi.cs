using System.Net.Http.Json;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Serialization;
using LojaVirtual.Models;
using Microsoft.Extensions.Options;

namespace LojaVirtual.Services;

public sealed class MetaConversionsApi : IMetaConversionsApi
{
    private const string GraphApiBaseUrl = "https://graph.facebook.com";
    private readonly HttpClient _httpClient;
    private readonly MetaConversionsApiOptions _options;
    private readonly ILogger<MetaConversionsApi> _logger;
    private readonly string? _storefrontBaseUrl;

    public MetaConversionsApi(
        HttpClient httpClient,
        IOptions<MetaConversionsApiOptions> options,
        ILogger<MetaConversionsApi> logger,
        IConfiguration configuration)
    {
        _httpClient = httpClient;
        _options = options.Value;
        _logger = logger;
        _storefrontBaseUrl = configuration["Storefront:BaseUrl"]?.TrimEnd('/');
    }

    public async Task SendPurchaseAsync(Order order, CancellationToken cancellationToken = default)
    {
        if (!_options.Enabled || string.IsNullOrWhiteSpace(_options.AccessToken)) return;
        if (string.IsNullOrWhiteSpace(_options.PixelId))
            throw new MetaConversionsApiException("O Pixel ID da Meta não está configurado.");
        var eventSourceUrl = string.IsNullOrWhiteSpace(_options.EventSourceUrl)
            ? _storefrontBaseUrl
            : _options.EventSourceUrl.TrimEnd('/');
        if (!Uri.TryCreate(eventSourceUrl, UriKind.Absolute, out var sourceUri)
            || (sourceUri.Scheme != Uri.UriSchemeHttp && sourceUri.Scheme != Uri.UriSchemeHttps)
            || string.IsNullOrWhiteSpace(order.MarketingUserAgent))
        {
            throw new MetaConversionsApiException("A origem ou o User-Agent do evento web não está configurado.");
        }

        var payload = new MetaEventsRequest
        {
            Data =
            [
                new MetaEvent
                {
                    EventName = "Purchase",
                    EventTime = DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
                    EventId = $"angel-order-{order.Id}",
                    ActionSource = "website",
                    EventSourceUrl = eventSourceUrl!.TrimEnd('/'),
                    ClientUserAgent = order.MarketingUserAgent,
                    UserData = new MetaUserData
                    {
                        Email = Hash(order.Email),
                        Phone = HashPhone(order.Phone)
                    },
                    CustomData = new MetaCustomData
                    {
                        Currency = "BRL",
                        Value = order.Total,
                        Contents = order.Items
                            .GroupBy(item => new { item.ProductId, item.UnitPrice })
                            .Select(group => new MetaContent
                            {
                                Id = group.Key.ProductId.ToString(System.Globalization.CultureInfo.InvariantCulture),
                                Quantity = group.Sum(item => item.Quantity),
                                ItemPrice = group.Key.UnitPrice
                            })
                            .ToArray(),
                        ContentType = "product"
                    }
                }
            ]
        };

        if (!string.IsNullOrWhiteSpace(_options.TestEventCode))
            payload.TestEventCode = _options.TestEventCode.Trim();

        HttpResponseMessage response;
        try
        {
            using var request = new HttpRequestMessage(
                HttpMethod.Post,
                $"{GraphApiBaseUrl}/{_options.GraphVersion.Trim('/')}/{_options.PixelId}/events")
            {
                Content = JsonContent.Create(payload)
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.AccessToken);
            response = await _httpClient.SendAsync(request, cancellationToken);
        }
        catch (HttpRequestException exception)
        {
            throw new MetaConversionsApiException("Falha de comunicação com a Meta.", exception);
        }
        catch (TaskCanceledException exception) when (!cancellationToken.IsCancellationRequested)
        {
            throw new MetaConversionsApiException("A comunicação com a Meta expirou.", exception);
        }

        using (response)
        {
            if (response.IsSuccessStatusCode) return;

            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogWarning("Meta Conversions API respondeu {StatusCode}: {Body}", response.StatusCode, body);
            throw new MetaConversionsApiException($"A Meta Conversions API respondeu {(int)response.StatusCode}.");
        }
    }

    private static string? Hash(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var normalized = value.Trim().ToLowerInvariant();
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalized))).ToLowerInvariant();
    }

    private static string? HashPhone(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var digits = new string(value.Where(char.IsDigit).ToArray());
        if (digits.Length is 10 or 11) digits = $"55{digits}";
        return Hash(digits);
    }

    private sealed class MetaEventsRequest
    {
        [JsonPropertyName("data")] public required IReadOnlyList<MetaEvent> Data { get; init; }
        [JsonPropertyName("test_event_code")] public string? TestEventCode { get; set; }
    }

    private sealed class MetaEvent
    {
        [JsonPropertyName("event_name")] public required string EventName { get; init; }
        [JsonPropertyName("event_time")] public long EventTime { get; init; }
        [JsonPropertyName("event_id")] public required string EventId { get; init; }
        [JsonPropertyName("action_source")] public required string ActionSource { get; init; }
        [JsonPropertyName("event_source_url")] public string? EventSourceUrl { get; init; }
        [JsonPropertyName("client_user_agent")] public required string ClientUserAgent { get; init; }
        [JsonPropertyName("user_data")] public required MetaUserData UserData { get; init; }
        [JsonPropertyName("custom_data")] public required MetaCustomData CustomData { get; init; }
    }

    private sealed class MetaUserData
    {
        [JsonPropertyName("em")] public string? Email { get; init; }
        [JsonPropertyName("ph")] public string? Phone { get; init; }
    }

    private sealed class MetaCustomData
    {
        [JsonPropertyName("currency")] public required string Currency { get; init; }
        [JsonPropertyName("value")] public decimal Value { get; init; }
        [JsonPropertyName("contents")] public required IReadOnlyList<MetaContent> Contents { get; init; }
        [JsonPropertyName("content_type")] public required string ContentType { get; init; }
    }

    private sealed class MetaContent
    {
        [JsonPropertyName("id")] public required string Id { get; init; }
        [JsonPropertyName("quantity")] public int Quantity { get; init; }
        [JsonPropertyName("item_price")] public decimal ItemPrice { get; init; }
    }
}

public sealed class DisabledMetaConversionsApi : IMetaConversionsApi
{
    public Task SendPurchaseAsync(Order order, CancellationToken cancellationToken = default) => Task.CompletedTask;
}
