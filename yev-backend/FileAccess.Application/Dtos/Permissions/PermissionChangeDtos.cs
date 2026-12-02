using System.ComponentModel.DataAnnotations;
using FileAccess.Domain.Enums;

namespace FileAccess.Application.Dtos.Permissions;

// The password is always asked again before a change: a JWT alone does not prove the account owner is at the keyboard.
public abstract class PasswordConfirmedDto
{
    [Required(ErrorMessage = "Enter your password.")]
    public string Password { get; set; } = "";
}

public class GrantAccessDto : PasswordConfirmedDto
{
    [Required(ErrorMessage = "Choose a user or group.")]
    public string Principal { get; set; } = "";

    // Bit mask of FileSystemRights from the tick boxes.
    public int Rights { get; set; }

    public AppliesTo AppliesTo { get; set; } = AppliesTo.ThisFolderSubfoldersFiles;
}

public class ChangeAccessDto : PasswordConfirmedDto
{
    public long EntryId { get; set; }

    public int Rights { get; set; }

    public AppliesTo AppliesTo { get; set; } = AppliesTo.ThisFolderSubfoldersFiles;
}

public class RevokeAccessDto : PasswordConfirmedDto
{
    public long EntryId { get; set; }
}

public class RestrictAccessDto : PasswordConfirmedDto
{
    [Required(ErrorMessage = "Choose a user or group.")]
    public string Principal { get; set; } = "";

    public int Rights { get; set; }

    public AppliesTo AppliesTo { get; set; } = AppliesTo.ThisFolderSubfoldersFiles;

    // Domain Users may still open the folder and list it, nothing more.
    public bool EveryoneCanOpen { get; set; }
}

public class SetInheritanceDto : PasswordConfirmedDto
{
    public bool Enabled { get; set; }

    // When disabling: true keeps the inherited entries as explicit ones, false removes them.
    public bool Keep { get; set; } = true;
}
