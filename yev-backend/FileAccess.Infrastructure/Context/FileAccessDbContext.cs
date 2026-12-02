using FileAccess.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace FileAccess.Infrastructure.Context;

// New DB, so standard EF Core English constraint names. Holds scanned data only: no soft delete.
public partial class FileAccessDbContext : DbContext
{
    public FileAccessDbContext(DbContextOptions<FileAccessDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<FileServer> FileServers { get; set; }
    public virtual DbSet<TrackedFolder> TrackedFolders { get; set; }
    public virtual DbSet<FolderPermission> FolderPermissions { get; set; }
    public virtual DbSet<AdUser> AdUsers { get; set; }
    public virtual DbSet<AdGroup> AdGroups { get; set; }
    public virtual DbSet<AdGroupMember> AdGroupMembers { get; set; }
    public virtual DbSet<ScanSchedule> ScanSchedules { get; set; }
    public virtual DbSet<ScanRun> ScanRuns { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<FileServer>(entity =>
        {
            entity.HasIndex(e => e.Host, "IX_FileServers_Host").IsUnique();
            entity.Property(e => e.Host).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.Note).HasMaxLength(200);
            entity.Property(e => e.AgentUrl).HasMaxLength(200).IsUnicode(false);
            entity.Property(e => e.AgentKeyProtected).IsUnicode(false);
            entity.Property(e => e.AgentVersion).HasMaxLength(30).IsUnicode(false);
            entity.Property(e => e.CreatedBy).HasMaxLength(100);
            entity.Property(e => e.UpdatedBy).HasMaxLength(100);
        });

        modelBuilder.Entity<TrackedFolder>(entity =>
        {
            entity.Property(e => e.ServerIpOrHost).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.ShareName).HasMaxLength(200);
            entity.Property(e => e.FolderName).HasMaxLength(255);
            // SQL Server caps index keys at 1700 bytes (850 characters); the longest stored path is far below.
            entity.Property(e => e.FullPath).HasMaxLength(850);
            entity.Property(e => e.ErrorMessage).HasMaxLength(500);
            entity.Property(e => e.ScanStatus).HasConversion<string>().HasMaxLength(20).IsUnicode(false);
            entity.HasOne(e => e.Parent).WithMany().HasForeignKey(e => e.ParentId).OnDelete(DeleteBehavior.Restrict);
            // AclHash is included so a scan compares a folder without reading the table itself.
            // Not unique: SQL collations equate names NTFS keeps apart (e.g. "1" vs fullwidth "１"); the scanner dedups paths itself.
            entity.HasIndex(e => e.FullPath, "IX_TrackedFolders_FullPath").IncludeProperties(e => e.AclHash);
            entity.HasIndex(e => e.ParentId, "IX_TrackedFolders_ParentId");
            entity.HasIndex(e => e.ServerIpOrHost, "IX_TrackedFolders_ServerIpOrHost");
        });

        modelBuilder.Entity<FolderPermission>(entity =>
        {
            entity.Property(e => e.IdentityReference).HasMaxLength(255);
            entity.Property(e => e.AccountName).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.IdentityType).HasConversion<string>().HasMaxLength(10).IsUnicode(false);
            // The longest name of a rights mask is 208 characters.
            entity.Property(e => e.FileSystemRights).HasMaxLength(300).IsUnicode(false);
            entity.Property(e => e.AccessControlType).HasMaxLength(20).IsUnicode(false);
            entity.HasOne(e => e.Folder).WithMany(f => f.Permissions).HasForeignKey(e => e.FolderId).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => e.FolderId, "IX_FolderPermissions_FolderId");
            entity.HasIndex(e => e.AccountName, "IX_FolderPermissions_AccountName");
        });

        modelBuilder.Entity<AdUser>(entity =>
        {
            entity.HasKey(e => e.SamAccountName);
            entity.Property(e => e.SamAccountName).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.DisplayName).HasMaxLength(200);
            entity.Property(e => e.DistinguishedName).HasMaxLength(500);
            entity.Property(e => e.Department).HasMaxLength(200);
            entity.Property(e => e.Email).HasMaxLength(200).IsUnicode(false);
            entity.HasIndex(e => e.DisplayName, "IX_AdUsers_DisplayName");
        });

        modelBuilder.Entity<AdGroup>(entity =>
        {
            entity.HasKey(e => e.SamAccountName);
            entity.Property(e => e.SamAccountName).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.GroupName).HasMaxLength(200);
            entity.Property(e => e.DistinguishedName).HasMaxLength(500);
            entity.Property(e => e.Description).HasMaxLength(500);
        });

        modelBuilder.Entity<AdGroupMember>(entity =>
        {
            entity.Property(e => e.GroupSamAccountName).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.MemberSamAccountName).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.ResolvedRootUserSam).HasMaxLength(100).IsUnicode(false);
            entity.Property(e => e.MemberType).HasConversion<string>().HasMaxLength(10).IsUnicode(false);
            entity.HasOne(e => e.Group).WithMany().HasForeignKey(e => e.GroupSamAccountName).OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(e => new { e.GroupSamAccountName, e.ResolvedRootUserSam }, "IX_AdGroupMembers_Group_ResolvedUser");
            entity.HasIndex(e => e.ResolvedRootUserSam, "IX_AdGroupMembers_ResolvedRootUserSam");
            entity.HasIndex(e => e.MemberSamAccountName, "IX_AdGroupMembers_MemberSamAccountName");
        });

        modelBuilder.Entity<ScanSchedule>(entity =>
        {
            entity.Property(e => e.Id).ValueGeneratedNever();
        });

        modelBuilder.Entity<ScanRun>(entity =>
        {
            entity.Property(e => e.StartedBy).HasMaxLength(100);
            entity.Property(e => e.RunAs).HasMaxLength(200);
            entity.Property(e => e.Targets).HasMaxLength(4000);
            entity.Property(e => e.Message).HasMaxLength(1000);
        });
    }
}
