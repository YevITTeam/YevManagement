using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Asset.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddAuditOperation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Operation",
                table: "AuditTrails",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "OperationId",
                table: "AuditTrails",
                type: "uniqueidentifier",
                nullable: false,
                defaultValueSql: "NEWID()");

            // Existing rows: one operation per (user, save timestamp), which is what one SaveChanges stamped.
            migrationBuilder.Sql(@"
SELECT d.ChangedBy, d.ChangedAt, NEWID() AS OperationId INTO #AuditOps
FROM (SELECT DISTINCT ChangedBy, ChangedAt FROM AuditTrails) d;
UPDATE a SET OperationId = o.OperationId
FROM AuditTrails a JOIN #AuditOps o ON o.ChangedBy = a.ChangedBy AND o.ChangedAt = a.ChangedAt;
DROP TABLE #AuditOps;");

            migrationBuilder.CreateIndex(
                name: "IX_AuditTrails_OperationId",
                table: "AuditTrails",
                column: "OperationId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_AuditTrails_OperationId",
                table: "AuditTrails");

            migrationBuilder.DropColumn(
                name: "Operation",
                table: "AuditTrails");

            migrationBuilder.DropColumn(
                name: "OperationId",
                table: "AuditTrails");
        }
    }
}
