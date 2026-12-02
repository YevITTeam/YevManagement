using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Asset.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddUsbAgentRemoteUninstall : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "UninstallRequestedAt",
                table: "UsbAgents",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "UninstallRequestedBy",
                table: "UsbAgents",
                type: "nvarchar(150)",
                maxLength: 150,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "UninstallSignature",
                table: "UsbAgents",
                type: "nvarchar(1024)",
                maxLength: 1024,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "UninstallRequestedAt",
                table: "UsbAgents");

            migrationBuilder.DropColumn(
                name: "UninstallRequestedBy",
                table: "UsbAgents");

            migrationBuilder.DropColumn(
                name: "UninstallSignature",
                table: "UsbAgents");
        }
    }
}
