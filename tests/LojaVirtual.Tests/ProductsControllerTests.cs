using System.Reflection;
using LojaVirtual.Controllers;
using LojaVirtual.Data;
using LojaVirtual.Models;
using LojaVirtual.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Options;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using System.Net.Http;
using Microsoft.AspNetCore.WebUtilities;
using Xunit;

namespace LojaVirtual.Tests;

public sealed class ProductsControllerTests
{
    [Fact]
    public async Task SetPrimaryImage_moves_selected_image_to_first_and_marks_only_it_primary()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.Add(new Product { Id = 42, Name = "Brinco" });
        context.ProductMedias.AddRange(
            new ProductMedia { Id = 1, ProductId = 42, Type = "image", Url = "one", SortOrder = 0, IsPrimary = true },
            new ProductMedia { Id = 2, ProductId = 42, Type = "image", Url = "two", SortOrder = 1 });
        await context.SaveChangesAsync();

        var controller = CreateController(context, new RecordingStorage());
        await controller.SetPrimaryImage(42, 2);

        var images = await context.ProductMedias.OrderBy(media => media.SortOrder).ToListAsync();
        Assert.Equal([2, 1], images.Select(media => media.Id).ToList());
        Assert.Equal(2, Assert.Single(images, media => media.IsPrimary).Id);
    }

    [Fact]
    public async Task MoveMedia_persists_image_order_and_promotes_image_when_moved_to_first()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.Add(new Product { Id = 42, Name = "Brinco" });
        context.ProductMedias.AddRange(
            new ProductMedia { Id = 1, ProductId = 42, Type = "image", Url = "one", SortOrder = 0, IsPrimary = true },
            new ProductMedia { Id = 2, ProductId = 42, Type = "image", Url = "two", SortOrder = 1 },
            new ProductMedia { Id = 3, ProductId = 42, Type = "image", Url = "three", SortOrder = 2 });
        await context.SaveChangesAsync();

        var controller = CreateController(context, new RecordingStorage());
        await controller.MoveMedia(42, 2, "up");

        var images = await context.ProductMedias.OrderBy(media => media.SortOrder).ToListAsync();
        Assert.Equal([2, 1, 3], images.Select(media => media.Id).ToList());
        Assert.True(images[0].IsPrimary);
    }

    [Fact]
    public async Task Edit_adds_new_images_at_the_end_without_replacing_primary()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.Add(new Product { Id = 42, Name = "Brinco" });
        context.ProductMedias.AddRange(
            new ProductMedia { Id = 1, ProductId = 42, Type = "image", Url = "one", SortOrder = 0, IsPrimary = true },
            new ProductMedia { Id = 2, ProductId = 42, Type = "image", Url = "two", SortOrder = 1 });
        await context.SaveChangesAsync();

        var controller = CreateController(context, new RecordingStorage());
        await controller.Edit(42, new Product { Id = 42, Name = "Brinco", IsAvailable = true, IsActive = true },
            [new FormFile(new MemoryStream([1]), 0, 1, "imageFiles", "new.png") { Headers = new HeaderDictionary(), ContentType = "image/png" }], null);

        var images = await context.ProductMedias.OrderBy(media => media.SortOrder).ToListAsync();
        Assert.Equal([1, 2, 3], images.Select(media => media.Id).ToList());
        Assert.Equal(1, Assert.Single(images, media => media.IsPrimary).Id);
    }

    [Fact]
    public async Task DeleteMedia_promotes_the_next_image_when_primary_is_deleted()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.Add(new Product { Id = 42, Name = "Brinco" });
        context.ProductMedias.AddRange(
            new ProductMedia { Id = 1, ProductId = 42, Type = "image", Url = "one", SortOrder = 0, IsPrimary = true },
            new ProductMedia { Id = 2, ProductId = 42, Type = "image", Url = "two", SortOrder = 1 });
        await context.SaveChangesAsync();

        var controller = CreateController(context, new RecordingStorage());
        await controller.DeleteMedia(42, 1);

        var promoted = await context.ProductMedias.SingleAsync();
        Assert.Equal(2, promoted.Id);
        Assert.True(promoted.IsPrimary);
    }

    [Fact]
    public async Task DeleteMedia_removes_only_the_selected_media_and_keeps_the_edit_page_open()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.Add(new Product { Id = 42, Name = "Brinco" });
        context.ProductMedias.Add(new ProductMedia
        {
            Id = 7,
            ProductId = 42,
            Type = "image",
            Url = "https://res.cloudinary.com/vnrcuol7/image/upload/v123/angel-acessorios/products/42/first.png"
        });
        context.ProductMedias.Add(new ProductMedia
        {
            Id = 8,
            ProductId = 42,
            Type = "image",
            Url = "https://res.cloudinary.com/vnrcuol7/image/upload/v123/angel-acessorios/products/42/second.png"
        });
        context.ProductMedias.Add(new ProductMedia
        {
            Id = 9,
            ProductId = 42,
            Type = "image",
            Url = "https://res.cloudinary.com/vnrcuol7/image/upload/v123/angel-acessorios/products/42/third.png"
        });
        await context.SaveChangesAsync();

        var storage = new RecordingStorage();
        var controller = CreateController(context, storage);

        var result = await controller.DeleteMedia(42, 8);

        var redirect = Assert.IsType<RedirectToActionResult>(result);
        Assert.Equal(nameof(ProductsController.Edit), redirect.ActionName);
        Assert.Equal(42, redirect.RouteValues!["id"]);
        Assert.Null(await context.ProductMedias.SingleOrDefaultAsync(media => media.Id == 8));
        Assert.Equal([7, 9], await context.ProductMedias.OrderBy(media => media.Id).Select(media => media.Id).ToListAsync());
        Assert.Equal("angel-acessorios/products/42/second", Assert.Single(storage.DeletedPublicIds));
        Assert.Equal("Mídia removida com sucesso.", controller.TempData["SuccessMessage"]);

        await controller.DeleteMedia(42, 7);

        Assert.Equal([9], await context.ProductMedias.OrderBy(media => media.Id).Select(media => media.Id).ToListAsync());
        Assert.Equal(["angel-acessorios/products/42/second", "angel-acessorios/products/42/first"], storage.DeletedPublicIds);
    }

    [Fact]
    public async Task DeleteMedia_rejects_a_media_id_that_belongs_to_another_product()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.AddRange(new Product { Id = 41, Name = "Outro" }, new Product { Id = 42, Name = "Brinco" });
        context.ProductMedias.Add(new ProductMedia { Id = 8, ProductId = 41, Type = "image", Url = "https://res.cloudinary.com/vnrcuol7/image/upload/angel-acessorios/products/41/other.png" });
        await context.SaveChangesAsync();

        var storage = new RecordingStorage();
        var controller = CreateController(context, storage);

        var result = await controller.DeleteMedia(42, 8);

        var redirect = Assert.IsType<RedirectToActionResult>(result);
        Assert.Equal(42, redirect.RouteValues!["id"]);
        Assert.NotNull(await context.ProductMedias.SingleOrDefaultAsync(media => media.Id == 8));
        Assert.Empty(storage.DeletedPublicIds);
        Assert.Equal("A mídia selecionada não pertence a este produto ou já foi removida.", controller.TempData["ErrorMessage"]);
    }

    [Fact]
    public async Task DeleteMedia_does_not_delete_a_cloudinary_asset_still_referenced_by_another_media()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.Add(new Product { Id = 42, Name = "Brinco" });
        const string firstUrl = "https://res.cloudinary.com/vnrcuol7/image/upload/v123/angel-acessorios/products/42/shared.png";
        const string secondReference = "https://res.cloudinary.com/vnrcuol7/image/upload/v456/angel-acessorios/products/42/shared.png";
        context.ProductMedias.AddRange(
            new ProductMedia { Id = 7, ProductId = 42, Type = "image", Url = firstUrl },
            new ProductMedia { Id = 8, ProductId = 42, Type = "image", Url = secondReference });
        await context.SaveChangesAsync();

        var storage = new RecordingStorage();
        var controller = CreateController(context, storage);

        await controller.DeleteMedia(42, 7);

        Assert.Null(await context.ProductMedias.SingleOrDefaultAsync(media => media.Id == 7));
        Assert.NotNull(await context.ProductMedias.SingleOrDefaultAsync(media => media.Id == 8));
        Assert.Empty(storage.DeletedPublicIds);
    }

    [Fact]
    public async Task DeleteMedia_accepts_form_encoded_ids_for_two_consecutive_requests()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var context = CreateContext(connection);
        await context.Database.EnsureCreatedAsync();
        context.Products.Add(new Product { Id = 42, Name = "Brinco" });
        context.ProductMedias.AddRange(
            new ProductMedia { Id = 7, ProductId = 42, Type = "image", Url = "/images/products/first.png" },
            new ProductMedia { Id = 8, ProductId = 42, Type = "image", Url = "/images/products/second.png" },
            new ProductMedia { Id = 9, ProductId = 42, Type = "image", Url = "/images/products/third.png" });
        await context.SaveChangesAsync();

        var controller = CreateController(context, new RecordingStorage());

        static async Task<(int ProductId, int MediaId)> ReadFormIdsAsync(int productId, int mediaId)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, "/Products/DeleteMedia")
            {
                Content = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["productId"] = productId.ToString(),
                    ["mediaId"] = mediaId.ToString()
                })
            };
            var values = QueryHelpers.ParseQuery(await request.Content.ReadAsStringAsync());
            return (int.Parse(values["productId"]!), int.Parse(values["mediaId"]!));
        }

        var firstRequest = await ReadFormIdsAsync(42, 7);
        var firstResult = await controller.DeleteMedia(firstRequest.ProductId, firstRequest.MediaId);
        var secondRequest = await ReadFormIdsAsync(42, 8);
        var secondResult = await controller.DeleteMedia(secondRequest.ProductId, secondRequest.MediaId);

        Assert.Equal(42, Assert.IsType<RedirectToActionResult>(firstResult).RouteValues!["id"]);
        Assert.Equal(42, Assert.IsType<RedirectToActionResult>(secondResult).RouteValues!["id"]);
        Assert.Equal([9], await context.ProductMedias.OrderBy(media => media.Id).Select(media => media.Id).ToListAsync());
    }

    [Fact]
    public void DeleteMedia_requires_post_and_antiforgery()
    {
        var method = typeof(ProductsController).GetMethod(nameof(ProductsController.DeleteMedia))!;

        Assert.NotNull(method.GetCustomAttribute<HttpPostAttribute>());
        Assert.NotNull(method.GetCustomAttribute<ValidateAntiForgeryTokenAttribute>());
    }

    private static AppDbContext CreateContext(SqliteConnection connection) =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(connection)
            .Options);

    private static ProductsController CreateController(AppDbContext context, RecordingStorage storage)
    {
        var controller = new ProductsController(
            context,
            new TestWebHostEnvironment(),
            new ProductImageService(storage),
            Options.Create(new CloudinaryOptions { CloudName = "vnrcuol7" }));
        controller.TempData = new TempDataDictionary(new DefaultHttpContext(), new RecordingTempDataProvider());
        return controller;
    }

    private sealed class RecordingTempDataProvider : ITempDataProvider
    {
        public IDictionary<string, object> LoadTempData(HttpContext context) => new Dictionary<string, object>();

        public void SaveTempData(HttpContext context, IDictionary<string, object> values) { }
    }

    private sealed class RecordingStorage : IImageStorage
    {
        public List<string> DeletedPublicIds { get; } = [];

        public Task<StoredImage> UploadAsync(IFormFile file, string folder, CancellationToken cancellationToken = default) =>
            Task.FromResult(new StoredImage($"/images/products/{file.FileName}", $"local:/{file.FileName}"));

        public Task DeleteAsync(string publicId, CancellationToken cancellationToken = default)
        {
            DeletedPublicIds.Add(publicId);
            return Task.CompletedTask;
        }
    }

    private sealed class TestWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = nameof(ProductsControllerTests);
        public string EnvironmentName { get; set; } = "Test";
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
