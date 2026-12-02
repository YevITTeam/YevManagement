using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FileAccess.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class InitialFileAccess : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AdGroups",
                columns: table => new
                {
                    SamAccountName = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    GroupName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DistinguishedName = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AdGroups", x => x.SamAccountName);
                });

            migrationBuilder.CreateTable(
                name: "AdUsers",
                columns: table => new
                {
                    SamAccountName = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    DisplayName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    DistinguishedName = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Department = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    Email = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AdUsers", x => x.SamAccountName);
                });

            migrationBuilder.CreateTable(
                name: "FileServers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Host = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    ScanEnabled = table.Column<bool>(type: "bit", nullable: false),
                    AgentUrl = table.Column<string>(type: "varchar(200)", unicode: false, maxLength: 200, nullable: true),
                    AgentKeyProtected = table.Column<string>(type: "varchar(max)", unicode: false, nullable: true),
                    AgentVersion = table.Column<string>(type: "varchar(30)", unicode: false, maxLength: 30, nullable: true),
                    AgentSupportsHmac = table.Column<bool>(type: "bit", nullable: false),
                    AgentStatus = table.Column<byte>(type: "tinyint", nullable: false),
                    AgentCheckedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FileServers", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ScanRuns",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    FinishedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Status = table.Column<byte>(type: "tinyint", nullable: false),
                    StartedBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    RunAs = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    DirectoryOnly = table.Column<bool>(type: "bit", nullable: false),
                    Targets = table.Column<string>(type: "nvarchar(4000)", maxLength: 4000, nullable: false),
                    FolderCount = table.Column<int>(type: "int", nullable: false),
                    ChangedCount = table.Column<int>(type: "int", nullable: false),
                    RemovedCount = table.Column<int>(type: "int", nullable: false),
                    AccessDeniedCount = table.Column<int>(type: "int", nullable: false),
                    ErrorCount = table.Column<int>(type: "int", nullable: false),
                    Message = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    Warnings = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ScanRuns", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ScanSchedules",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false),
                    Enabled = table.Column<bool>(type: "bit", nullable: false),
                    Days = table.Column<int>(type: "int", nullable: false),
                    NextRunAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    MaxDepth = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ScanSchedules", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TrackedFolders",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ParentId = table.Column<int>(type: "int", nullable: true),
                    ServerIpOrHost = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    ShareName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    FolderName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    FullPath = table.Column<string>(type: "nvarchar(850)", maxLength: 850, nullable: false),
                    DepthLevel = table.Column<int>(type: "int", nullable: false),
                    IsInheritanceBroken = table.Column<bool>(type: "bit", nullable: false),
                    ScanStatus = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    ErrorMessage = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    LastChangedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    AclHash = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TrackedFolders", x => x.Id);
                    table.ForeignKey(
                        name: "FK_TrackedFolders_TrackedFolders_ParentId",
                        column: x => x.ParentId,
                        principalTable: "TrackedFolders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "AdGroupMembers",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    GroupSamAccountName = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    MemberSamAccountName = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    MemberType = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    ResolvedRootUserSam = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AdGroupMembers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AdGroupMembers_AdGroups_GroupSamAccountName",
                        column: x => x.GroupSamAccountName,
                        principalTable: "AdGroups",
                        principalColumn: "SamAccountName",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "FolderPermissions",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    FolderId = table.Column<int>(type: "int", nullable: false),
                    IdentityReference = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    AccountName = table.Column<string>(type: "varchar(100)", unicode: false, maxLength: 100, nullable: false),
                    IdentityType = table.Column<string>(type: "varchar(10)", unicode: false, maxLength: 10, nullable: false),
                    FileSystemRights = table.Column<string>(type: "varchar(300)", unicode: false, maxLength: 300, nullable: false),
                    AccessControlType = table.Column<string>(type: "varchar(20)", unicode: false, maxLength: 20, nullable: false),
                    IsInherited = table.Column<bool>(type: "bit", nullable: false),
                    InheritanceFlags = table.Column<int>(type: "int", nullable: false),
                    PropagationFlags = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FolderPermissions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FolderPermissions_TrackedFolders_FolderId",
                        column: x => x.FolderId,
                        principalTable: "TrackedFolders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AdGroupMembers_Group_ResolvedUser",
                table: "AdGroupMembers",
                columns: new[] { "GroupSamAccountName", "ResolvedRootUserSam" });

            migrationBuilder.CreateIndex(
                name: "IX_AdGroupMembers_MemberSamAccountName",
                table: "AdGroupMembers",
                column: "MemberSamAccountName");

            migrationBuilder.CreateIndex(
                name: "IX_AdGroupMembers_ResolvedRootUserSam",
                table: "AdGroupMembers",
                column: "ResolvedRootUserSam");

            migrationBuilder.CreateIndex(
                name: "IX_AdUsers_DisplayName",
                table: "AdUsers",
                column: "DisplayName");

            migrationBuilder.CreateIndex(
                name: "IX_FileServers_Host",
                table: "FileServers",
                column: "Host",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_FolderPermissions_AccountName",
                table: "FolderPermissions",
                column: "AccountName");

            migrationBuilder.CreateIndex(
                name: "IX_FolderPermissions_FolderId",
                table: "FolderPermissions",
                column: "FolderId");

            migrationBuilder.CreateIndex(
                name: "IX_TrackedFolders_FullPath",
                table: "TrackedFolders",
                column: "FullPath",
                unique: true)
                .Annotation("SqlServer:Include", new[] { "AclHash" });

            migrationBuilder.CreateIndex(
                name: "IX_TrackedFolders_ParentId",
                table: "TrackedFolders",
                column: "ParentId");

            migrationBuilder.CreateIndex(
                name: "IX_TrackedFolders_ServerIpOrHost",
                table: "TrackedFolders",
                column: "ServerIpOrHost");

            // Readers are not blocked while a scan writes. ALTER DATABASE and full-text DDL cannot run inside the migration transaction.
            migrationBuilder.Sql("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;", suppressTransaction: true);
            // Name search matches word prefixes through this index; LIKE '%x%' over millions of paths took seconds per keystroke.
            migrationBuilder.Sql("IF NOT EXISTS (SELECT 1 FROM sys.fulltext_catalogs WHERE name = 'FileAccessCatalog') CREATE FULLTEXT CATALOG FileAccessCatalog;", suppressTransaction: true);
            migrationBuilder.Sql("CREATE FULLTEXT INDEX ON TrackedFolders (FolderName LANGUAGE 0) KEY INDEX PK_TrackedFolders ON FileAccessCatalog WITH CHANGE_TRACKING AUTO;", suppressTransaction: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM sys.fulltext_indexes WHERE object_id = OBJECT_ID('TrackedFolders')) DROP FULLTEXT INDEX ON TrackedFolders;", suppressTransaction: true);
            migrationBuilder.Sql("IF EXISTS (SELECT 1 FROM sys.fulltext_catalogs WHERE name = 'FileAccessCatalog') DROP FULLTEXT CATALOG FileAccessCatalog;", suppressTransaction: true);

            migrationBuilder.DropTable(
                name: "AdGroupMembers");

            migrationBuilder.DropTable(
                name: "AdUsers");

            migrationBuilder.DropTable(
                name: "FileServers");

            migrationBuilder.DropTable(
                name: "FolderPermissions");

            migrationBuilder.DropTable(
                name: "ScanRuns");

            migrationBuilder.DropTable(
                name: "ScanSchedules");

            migrationBuilder.DropTable(
                name: "AdGroups");

            migrationBuilder.DropTable(
                name: "TrackedFolders");
        }
    }
}
