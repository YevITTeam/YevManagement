using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Attendance.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddLogRetention : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "AuditTrailRetentionDays",
                table: "AttendanceSettings",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "LastLogCleanupDate",
                table: "AttendanceSettings",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "LogCleanupTime",
                table: "AttendanceSettings",
                type: "time",
                nullable: false,
                defaultValue: new TimeOnly(2, 0, 0));

            migrationBuilder.AddColumn<int>(
                name: "MailLogRetentionDays",
                table: "AttendanceSettings",
                type: "int",
                nullable: true);

            migrationBuilder.Sql("UPDATE AttendanceSettings SET AuditTrailRetentionDays = 730, MailLogRetentionDays = 365");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AuditTrailRetentionDays",
                table: "AttendanceSettings");

            migrationBuilder.DropColumn(
                name: "LastLogCleanupDate",
                table: "AttendanceSettings");

            migrationBuilder.DropColumn(
                name: "LogCleanupTime",
                table: "AttendanceSettings");

            migrationBuilder.DropColumn(
                name: "MailLogRetentionDays",
                table: "AttendanceSettings");
        }
    }
}
