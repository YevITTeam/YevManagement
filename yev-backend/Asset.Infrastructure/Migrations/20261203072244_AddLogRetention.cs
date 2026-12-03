using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Asset.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddLogRetention : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AuditTrailRetentionDays",
                table: "AssetSettings",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "LastLogCleanupDate",
                table: "AssetSettings",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "LogCleanupTime",
                table: "AssetSettings",
                type: "time",
                nullable: false,
                defaultValue: new TimeOnly(2, 0, 0));

            migrationBuilder.AddColumn<int>(
                name: "UsbAgentEventRetentionDays",
                table: "AssetSettings",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "UsbSessionRetentionDays",
                table: "AssetSettings",
                type: "int",
                nullable: true);

            migrationBuilder.Sql("UPDATE AssetSettings SET UsbSessionRetentionDays = 365, UsbAgentEventRetentionDays = 90, AuditTrailRetentionDays = 730");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AuditTrailRetentionDays",
                table: "AssetSettings");

            migrationBuilder.DropColumn(
                name: "LastLogCleanupDate",
                table: "AssetSettings");

            migrationBuilder.DropColumn(
                name: "LogCleanupTime",
                table: "AssetSettings");

            migrationBuilder.DropColumn(
                name: "UsbAgentEventRetentionDays",
                table: "AssetSettings");

            migrationBuilder.DropColumn(
                name: "UsbSessionRetentionDays",
                table: "AssetSettings");
        }
    }
}
