using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FileAccess.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class TrackedFolderPathNotUnique : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_TrackedFolders_FullPath",
                table: "TrackedFolders");

            migrationBuilder.CreateIndex(
                name: "IX_TrackedFolders_FullPath",
                table: "TrackedFolders",
                column: "FullPath")
                .Annotation("SqlServer:Include", new[] { "AclHash" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_TrackedFolders_FullPath",
                table: "TrackedFolders");

            migrationBuilder.CreateIndex(
                name: "IX_TrackedFolders_FullPath",
                table: "TrackedFolders",
                column: "FullPath",
                unique: true)
                .Annotation("SqlServer:Include", new[] { "AclHash" });
        }
    }
}
