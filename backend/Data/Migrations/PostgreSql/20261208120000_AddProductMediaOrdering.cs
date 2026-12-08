using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LojaVirtual.Data.Migrations.PostgreSql;

public partial class AddProductMediaOrdering : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>("IsPrimary", "ProductMedias", type: "boolean", nullable: false, defaultValue: false);
        migrationBuilder.AddColumn<int>("SortOrder", "ProductMedias", type: "integer", nullable: false, defaultValue: 0);
        migrationBuilder.Sql("""
            WITH ranked AS (
                SELECT "Id", ROW_NUMBER() OVER (PARTITION BY "ProductId" ORDER BY "Id") - 1 AS position
                FROM "ProductMedias"
            )
            UPDATE "ProductMedias" media
            SET "SortOrder" = ranked.position
            FROM ranked
            WHERE media."Id" = ranked."Id";
            """);
        migrationBuilder.Sql("""
            WITH first_images AS (
                SELECT media."Id",
                       ROW_NUMBER() OVER (
                           PARTITION BY media."ProductId"
                           ORDER BY (NULLIF(product."ImageUrl", '') IS NOT NULL AND media."Url" = product."ImageUrl") DESC,
                                    media."SortOrder", media."Id"
                       ) AS position
                FROM "ProductMedias" media
                INNER JOIN "Products" product ON product."Id" = media."ProductId"
                WHERE media."Type" = 'image'
            )
            UPDATE "ProductMedias" media
            SET "IsPrimary" = true
            FROM first_images
            WHERE media."Id" = first_images."Id" AND first_images.position = 1;
            """);
        migrationBuilder.CreateIndex("IX_ProductMedias_ProductId_SortOrder", "ProductMedias", new[] { "ProductId", "SortOrder" });
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex("IX_ProductMedias_ProductId_SortOrder", "ProductMedias");
        migrationBuilder.DropColumn("IsPrimary", "ProductMedias");
        migrationBuilder.DropColumn("SortOrder", "ProductMedias");
    }
}
