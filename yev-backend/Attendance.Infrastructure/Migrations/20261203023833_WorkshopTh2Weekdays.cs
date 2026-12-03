using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Attendance.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class WorkshopTh2Weekdays : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Th2Weekdays",
                table: "Workshops",
                type: "int",
                nullable: false,
                defaultValue: 0);

            // Tra Vinh: Monday, Wednesday, Saturday (bits 1, 3, 6).
            migrationBuilder.Sql("UPDATE Workshops SET Th2Weekdays = 74 WHERE WorkshopCode = 'TV'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Th2Weekdays",
                table: "Workshops");
        }
    }
}
