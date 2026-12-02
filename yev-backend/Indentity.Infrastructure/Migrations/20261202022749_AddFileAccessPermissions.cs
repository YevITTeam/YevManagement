using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Identity.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddFileAccessPermissions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
INSERT INTO Permissions (Code, Module, Description)
SELECT v.Code, N'FileAccess', v.Description
FROM (VALUES
    (N'FileAccess.Folder.View', N'Xem quyền thư mục, tra cứu user/group, tư vấn quyền, báo cáo và danh sách file server'),
    (N'FileAccess.Scan.Run', N'Quét file server, đồng bộ AD, quét lại một thư mục'),
    (N'FileAccess.Folder.Edit', N'Cấp, sửa, gỡ, giới hạn quyền thư mục và bật/tắt kế thừa (Windows kiểm quyền thật)'),
    (N'FileAccess.Group.Edit', N'Tạo security group và thêm/bớt thành viên (AD kiểm quyền thật)'),
    (N'FileAccess.Setting.Manage', N'Quản lý file server và agent, lịch quét, gỡ thư mục khỏi dữ liệu')
) AS v(Code, Description)
WHERE NOT EXISTS (SELECT 1 FROM Permissions p WHERE p.Code = v.Code);

INSERT INTO RolePermissions (RoleId, PermissionId)
SELECT r.Id, p.Id FROM Roles r CROSS JOIN Permissions p
WHERE r.RoleName = N'Admin' AND r.IsDeleted = 0 AND p.Code LIKE N'FileAccess.%'
  AND NOT EXISTS (SELECT 1 FROM RolePermissions rp WHERE rp.RoleId = r.Id AND rp.PermissionId = p.Id);
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(@"
DELETE FROM RolePermissions WHERE PermissionId IN (SELECT Id FROM Permissions WHERE Code LIKE N'FileAccess.%');
DELETE FROM Permissions WHERE Code LIKE N'FileAccess.%';
");
        }
    }
}
