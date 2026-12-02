# file-access-module.md — Module FileAccess (Quyền thư mục)

> Quét quyền NTFS trên các file server và user/group trong AD, cho xem **ai vào được thư mục nào** (kể cả quyền đến qua group lồng nhau), đổi quyền thư mục và thành viên group ngay trên web.
> Port từ PermissionMatrix (`external-projects/AD_Authorization`). **Agent trên file server vẫn là project `PermissionMatrix.Agent` ở repo đó** (deploy riêng, giao thức không đổi + thêm chữ ký HMAC).
> 4 project `FileAccess.Domain/Application/Infrastructure/Api`, DB riêng `YevFileAccessManagement` (production `YevFileAccessManagement_Production`), connection `FileAccessManagementConnection`.
> App PermissionMatrix cũ (DB `PermissionMatrix`, `:5000`) **vẫn chạy song song** tới khi chuyển hẳn: agent phải nhận được cả hai.
> **Ngôn ngữ: module này là tiếng Anh ở mọi locale** (ngoại lệ của luật UI tiếng Việt). Message BE theo bảng thuật ngữ trong `external-projects/AD_Authorization/AGENTS.md`. Chuỗi FE chỉ nằm ở `yev-frontend/src/modules/file-access/messages/en.json`, không có trong `vi.json`/`ja.json`. `FileAccessIntl` (layout `(file-access)`) ghi đè các namespace đó, kể cả `Common`, để component dùng chung cũng ra tiếng Anh. Thêm key mới thì chỉ thêm vào `en.json`.

| Cần gì | Mục |
|---|---|
| Bảng, quan hệ | §1 |
| Quét: ghi theo thay đổi, xoá thư mục đã mất, lịch | §2 |
| Đổi quyền / group: hỏi lại mật khẩu, agent vs SMB | §3 |
| File server + agent (UI, key, HMAC, tự cập nhật) | §4 |
| Phân quyền, cấu hình, triển khai | §5, §6 |
| **Hợp đồng API cho FE** | §7 |

## 1. Bảng
- `FileServers` — server được phép quét (đăng ký trên UI). `Host` unique (IP/tên, chữ thường), `Note`, `ScanEnabled` (có trong lịch quét), `AgentUrl?` (null = không có agent → quét/đổi quyền qua SMB), `AgentKeyProtected` (key agent mã hoá bằng ASP.NET Data Protection, không bao giờ trả về FE), `AgentVersion`, `AgentSupportsHmac`, `AgentStatus` (0 Chưa có · 1 Trực tuyến · 2 Bản cũ (agent không có `/version`, phải cài tay) · 3 Sai key · 4 Không liên lạc được), `AgentCheckedAt`, `CreatedBy/At`, `UpdatedBy/At`. Xoá cứng; dữ liệu đã quét của host vẫn giữ.
- `TrackedFolders` — 1 dòng/thư mục (production ~2,3 triệu). Gốc là **nút server** (`ParentId` null, `ShareName` ""), con là share, rồi thư mục. `FullPath` có index **không unique** (INCLUDE `AclHash`): collation SQL coi `△1` và `△１` (số toàn khổ) là một, NTFS thì không; scanner tự khử trùng theo `OrdinalIgnoreCase`, `ParentId` (FK tự tham chiếu Restrict), `ServerIpOrHost` (index), `FolderName` (Full-Text, catalog `FileAccessCatalog`), `DepthLevel`, `IsInheritanceBroken`, `ScanStatus` (chuỗi `Success/AccessDenied/Error`), `ErrorMessage`, `LastChangedAt` (lần cuối dữ liệu đổi, không phải lần cuối quét), `AclHash` (băm của những gì lần quét lưu cho thư mục).
- `FolderPermissions` — mục quyền (ACE) của thư mục, chỉ principal của domain + Everyone + SID không dịch được. Cấp sâu hơn `FileAccess:FullAclDepth` (mặc định 1 cấp dưới share) **chỉ lưu explicit**; quyền kế thừa suy ra bằng cách đi ngược lên cha (`EffectivePermissions.ResolveAsync`) tới thư mục tắt kế thừa.
- `AdUsers`, `AdGroups` (khoá `SamAccountName`), `AdGroupMembers` (1 dòng/(group, thành viên trực tiếp, user cuối); group con có thêm dòng `ResolvedRootUserSam` null) — chép nguyên AD mỗi lần quét, thay cả bảng trong 1 transaction (vài nghìn dòng).
- `ScanSchedules` (1 dòng Id=1: `Enabled`, `Days` bit theo `DayOfWeek` bit0 = CN, `NextRunAt` giờ VN, `MaxDepth` âm = không giới hạn), `ScanRuns` (mỗi lần quét: thời gian, `Status` 0 Đang chạy/1 Xong/2 Huỷ/3 Lỗi/4 Bị gián đoạn, người chạy, đối tượng, số thư mục/thay đổi/đã gỡ/lỗi, cảnh báo).
- DB bật `READ_COMMITTED_SNAPSHOT` (migration `InitialFileAccess`): người xem không bị chặn khi quét đang ghi.

## 2. Quét
- Một lượt tại một thời điểm (`ScanRunner` singleton, trạng thái trong bộ nhớ + dòng `ScanRuns`). Khởi động BE: dòng còn `Running` → `Interrupted` (app pool recycle/deploy giữa chừng; dữ liệu cũ vẫn còn vì quét cập nhật tại chỗ).
- Share không quét được (agent lỗi, ghi DB lỗi, không đọc được gốc) hoặc host không liệt kê được share → `ScanProgress.Fail`: thêm cảnh báo **và đếm vào lỗi**. Lượt vẫn `Status` = Xong nhưng message `Completed with errors`; FE hiện badge vàng khi Xong mà `ErrorCount > 0`.
- Thứ tự: đọc AD (LDAP, tài khoản app pool hoặc tài khoản người quét) → lưu AD → quét thư mục. Đích quét: host trần → mọi share dữ liệu (bỏ `C$`, `ADMIN$`…); hoặc đường dẫn UNC **trên server đã đăng ký** (chặn quét host lạ làm app pool tự xác thực SMB tới máy đó).
- Server có agent: agent duyệt cây tại chỗ (`AgentParallelism`, mặc định 8) và stream về; không có agent: BE duyệt qua SMB (`SmbParallelism`, mặc định 4, trần 8 — chạy chung tiến trình với mọi module).
- **Ghi theo thay đổi** (`FolderScanner.FlushAsync`, lô 1.000 thư mục để dưới giới hạn 2.100 tham số): tra `Id, AclHash` theo `FullPath` (index phủ, không đọc bảng chính) → thư mục mới thì INSERT, `AclHash` khác thì xoá ACE cũ + UPDATE, **giống thì không ghi gì**. Thư mục đã mất: giữ tập Id đã thấy trong bộ nhớ cho từng gốc, quét xong (không lỗi đọc nào dưới gốc đó) thì xoá Id dưới gốc không có trong tập, sâu trước nông sau. Có thư mục đọc lỗi → không xoá gì cho gốc đó (thư mục lỗi che mất con).
- Quét lại 1 thư mục (`POST Folder/{id}/rescan`) và sau mỗi lần đổi quyền: đọc lại riêng thư mục đó (qua agent nếu có), xoá bản kế thừa đã lưu ở các thư mục con.
- Lịch: `FileAccessScanBackgroundService` kiểm mỗi phút; đến giờ thì quét các share đã có của mọi server `ScanEnabled` (server chưa có share nào thì liệt kê share), tài khoản app pool. Đang có lượt khác chạy thì lịch giữ "đến hạn" và chạy ngay khi lượt kia xong. Đặt giờ lệch app PermissionMatrix cũ (cũ: 02:00) để không quét chồng.
- Tìm thư mục: chuỗi bắt đầu `\\` → tìm theo đầu `FullPath` (seek index); còn lại → Full-Text trên `FolderName`, **khớp đầu từ** (`ketoan` ra `KeToan_2024`, `toan` không ra) — đã chốt chấp nhận; có `\` ở giữa thì lọc thêm `FullPath` chứa chuỗi.

## 3. Đổi quyền thư mục và group AD
- **Luôn hỏi lại mật khẩu AD** cho mọi thao tác sửa (kể cả server có agent): `DomainCredentials.OpenSessionAsync` bind SimpleBind `YEV\sam` (Negotiate báo đúng với mọi mật khẩu khi tiến trình đã có vé Kerberos). Sai 3 lần → khoá thao tác 15 phút (dưới ngưỡng khoá của domain để không khoá tài khoản Windows). Mật khẩu không lưu, không log. Chỉ tài khoản domain `ActiveDirectory:Domain` (tài khoản nội bộ `TEST\…` bị từ chối).
- Server có agent: gửi `AgentRequest` (Actor = `YEV\sam`); agent hỏi Windows (Authz) user có quyền Change permissions trên thư mục không rồi mới sửa bằng tài khoản của nó. Không có agent: BE `LogonUser` (NEW_CREDENTIALS) và sửa qua SMB dưới quyền người dùng → file server tự quyết.
- Luật sửa DACL ở `FileAccess.Infrastructure/Permissions/AclEdit.cs` **và** bản của agent (`PermissionMatrix.Infrastructure/Permissions/AclEdit.cs`) — đổi luật phải sửa cả hai: Grant/Change/Revoke đúng 1 ACE; Restrict = tắt kế thừa, giữ SYSTEM/Administrators/CREATOR OWNER + Deny + `YEV\YEVAdmin`, cấp cho principal (+ tuỳ chọn Domain Users chỉ mở/xem danh sách); tắt kế thừa kiểu xoá bị từ chối nếu không còn Allow nào; ACE của `YEV\YEVAdmin` (theo SID) không sửa/gỡ được. Chỉ sửa được Allow; Deny chỉ gỡ.
- **Thao tác lâu đều chạy nền** qua `JobBoard` (singleton, mỗi việc một DI scope riêng vì scope của request đã huỷ): đổi quyền thư mục (`FolderAclWriter.StartAsync`; trong request chỉ kiểm mật khẩu + giữ 1 trong 2 chỗ, thao tác thứ 3 nhận lỗi ngay), sửa group AD (việc kết thúc khi lượt đồng bộ AD xong), quét lại 1 thư mục, gỡ thư mục khỏi dữ liệu. Kiểm tra (mật khẩu, đang quét, không tìm thấy) vẫn báo lỗi ngay trong request; qua được thì trả `JobDto` (`kind` 0 Permission/1 Rescan/2 Remove/3 Group). Trạng thái giữ **trong bộ nhớ** 12 giờ; app pool recycle giữa chừng thì mất trạng thái và thay đổi có thể dở dang. FE: khay `JobsTray` ở layout `(file-access)` hỏi `GET Job` 3 giây/lần khi còn việc chạy; xong thì toast + phát sự kiện (`lib/jobEvents.ts`) để màn đang mở tự tải lại (chi tiết thư mục, cây thư mục khi gỡ, trang group; group vừa tạo thì mở ra).
- Group AD: tạo security group (global) ở `FileAccess:GroupContainer` (trống = `CN=Users`), thêm/bớt thành viên — bằng credential của chính người dùng (AD quyết định). Sau đó việc nền tự chạy lượt "chỉ đồng bộ AD" và chờ nó xong; đang có lượt quét khác thì báo phải tự chạy "Sync AD only".

## 4. File server và agent
- Đăng ký/sửa trên trang **File server** (không sửa appsettings). Host không đổi được sau khi tạo. Có URL agent mà không nhập key → BE sinh key 48 ký tự hex, trả **một lần** kèm lệnh `.\Install-Agent.ps1 -Key "…" -Ip <host> -Port <port>`; agent đã cài sẵn (10.45.1.5, 10.45.3.5) thì nhập key cũ vào ô key. Key lưu bằng Data Protection, khoá ở `App_Data\DataProtection-Keys` (DPAPI máy) — **mất thư mục này = phải nhập lại key mọi server**.
- Danh sách hiện cả host đã có dữ liệu quét mà chưa đăng ký (`id` null) để đăng ký nhanh.
- `FileAccessAgentBackgroundService`: 5 phút/lần gọi `GET /version` mọi agent → cập nhật `AgentStatus/Version/SupportsHmac`; 1 giờ/lần đẩy gói ký sẵn ở `FileAccess:AgentUpdateFolder` (mặc định `App_Data\FileAccessAgentUpdate`, gồm `agent.zip` + `manifest.json` + `manifest.sig` từ `deploy/Publish-Agent.ps1` của PermissionMatrix) cho agent Trực tuyến có phiên bản thấp hơn, bỏ qua khi đang quét. Agent tự kiểm chữ ký ECDSA (khoá công khai nhúng trong agent; BE kiểm trước bằng cùng khoá công khai ở `AgentPackage.cs`).
- Xác thực BE → agent: agent báo `{"version", "hmac": true}` thì BE ký mỗi request — header `X-Timestamp` (giây Unix) + `X-Request-Signature` = Base64 HMAC-SHA256(key, `METHOD\npath\ntimestamp\nhex SHA-256 body`), lệch giờ/ghi nhớ chống phát lại 5 phút; agent cũ/chưa báo → header `X-Api-Key`. Agent mới vẫn nhận `X-Api-Key` cho app cũ tới khi đặt `Agent:AllowStaticKey=false`. Kênh vẫn là HTTP: chặn tường lửa cổng agent chỉ cho IP BE.

## 5. Phân quyền (seed migration `AddFileAccessPermissions` ở Identity, gán Admin)
| Mã | Cho phép |
|---|---|
| `FileAccess.Folder.View` | Mọi màn (layout FE chặn nếu thiếu): cây/quyền thư mục, tra cứu user/group, tư vấn quyền, báo cáo, xuất CSV, danh sách file server, kiểm tra agent |
| `FileAccess.Scan.Run` | Bắt đầu/huỷ quét, đồng bộ AD, quét lại 1 thư mục |
| `FileAccess.Folder.Edit` | Cấp/sửa/gỡ/giới hạn quyền, bật/tắt kế thừa (Windows vẫn kiểm quyền thật) |
| `FileAccess.Group.Edit` | Tạo group, thêm/bớt thành viên (AD vẫn kiểm quyền thật) |
| `FileAccess.Setting.Manage` | Đăng ký/sửa/xoá file server, key agent, lịch quét, gỡ thư mục khỏi dữ liệu |

## 6. Cấu hình và triển khai
- `appsettings.json`: `ConnectionStrings:FileAccessManagementConnection`; mục `FileAccess`: `GroupContainer`, `FullAclDepth` (1), `SmbParallelism` (4), `AgentParallelism` (8), `DefaultMaxDepth` (-1), `AgentUpdateFolder`; tuỳ chọn `AdServer`, `Domain` (mặc định lấy `ActiveDirectory:Domain`).
- Production: `AutoDeploy` giữ nguyên `appsettings*.json` trên server → **thêm tay** connection string + mục `FileAccess` vào appsettings production; tạo DB bằng `dotnet ef database update --project FileAccess.Infrastructure --startup-project CompanySystem.HostApi --connection "<chuỗi _Production>"` (migration chứa `ALTER DATABASE … READ_COMMITTED_SNAPSHOT` và Full-Text, chạy ngoài transaction); `dotnet ef database update` Identity để seed 5 permission.
- App pool phải chạy liên tục (AlwaysRunning, tắt idle timeout) thì lịch quét đêm mới chạy. Tài khoản app pool cần đọc được AD và (với server không agent) đọc được share.
- Lần quét đầu trên DB mới ghi ~2,2 GB một lần → chạy ban đêm.

## 7. API (`api/FileAccess/...`, mọi endpoint cần đăng nhập + quyền ở cột cuối)
| Route | Mô tả | Quyền |
|---|---|---|
| `GET FileServer` | `FileServerDto[]` = server đã đăng ký + host chỉ có dữ liệu (`id` null): `host, note, scanEnabled, agentUrl, hasAgentKey, agentSupportsHmac, agentVersion, agentStatus, agentCheckedAt, shareCount, folderCount` | View |
| `POST FileServer` · `PUT FileServer/{id}` | body `{host, note, scanEnabled, agentUrl, agentKey}` → `{server, agentKey: {key, installCommand} \| null}`; PUT đổi host → 400; PUT `agentKey` trống = giữ key cũ | Setting.Manage |
| `POST FileServer/{id}/agent-key` | `{key?}` (trống = sinh mới) → `{key, installCommand}` | Setting.Manage |
| `DELETE FileServer/{id}` · `POST FileServer/{id}/check` | xoá · kiểm tra agent ngay → `FileServerDto` | Setting.Manage · View |
| `GET Folder/children?parentId=` | `FolderNodeDto[]` (`id, name, fullPath, depth, inheritanceDisabled, scanStatus, hasChildren, hasExplicit, hasDirectUser`); `parentId` trống = nút server | View |
| `GET Folder/search?q=` | ≥3 ký tự, tối đa 30, xem §2 | View |
| `GET Folder/{id}/permissions` | `{folder: {…, viaAgent}, rules: EffectiveRuleDto[], directUsers, groups: {sam: {description, memberCount}}}`; `EffectiveRuleDto` = `id, accountName, identityReference, identityType, rights, accessType, isInherited, inheritedFrom, level, rightsMask, appliesTo` | View |
| `GET Folder/advisor?path=` | thư mục đã quét gần nhất (chính nó hoặc cha) → group theo `read/modify/fullControl` + `deny`, `directUsers`, `exact` | View |
| `POST Folder/{id}/rescan` · `DELETE Folder/{id}` | đọc lại quyền 1 thư mục · gỡ thư mục + con khỏi dữ liệu (không đụng file server); đang quét → 400; còn lại trả `JobDto` và chạy nền | Scan.Run · Setting.Manage |
| `POST Folder/{id}/grant\|change\|restrict\|revoke\|inheritance` | `{principal, rights, appliesTo, password}` · `{entryId, rights, appliesTo, password}` · `{principal, rights, appliesTo, everyoneCanOpen, password}` · `{entryId, password}` · `{enabled, keep, password}`; `rights` = bit mask `FileSystemRights` trong `0xF01FF`. Sai mật khẩu/đang đủ 2 việc → lỗi ngay; còn lại trả `JobDto` = `{id, kind, title, folderId, path, group, startedBy, startedAt, finishedAt, status (0 Running/1 Succeeded/2 Failed), message}` và chạy nền | Folder.Edit |
| `GET Job` | `JobDto[]` của chính người gọi, mới nhất trước (giữ 12 giờ, trong bộ nhớ) | View |
| `GET Directory/users/search?q=` · `GET Directory/users/{sam}/access` | ≤20 user · `{user, groups: [{group, description, via}], access: AccessRowDto[]}` (chính mình mà chưa có trong AD đã quét → danh sách rỗng thay vì 404) | View |
| `GET Directory/groups/search?q=` · `GET Directory/groups/{sam}/access` · `GET Directory/groups/{sam}/members` | ≤20 group · `{group, memberCount, children, parents, access}` · `{group, description, groups, members: [{…, via, direct}]}` | View |
| `GET Directory/users/{sam}/access/{folderId}/children` · `GET Directory/groups/{sam}/access/{folderId}/children` | `AccessChildDto[]` = `{folderId, path, inheritanceDisabled, hasChildren, entries: AccessRowDto[]}`: thư mục con mà user/group (kể cả qua group lồng) còn quyền. Quyền kế thừa tính tại chỗ từ `EffectivePermissions` của thư mục cha (chỉ mục áp xuống subfolder; dừng ở thư mục tắt kế thừa), vì cấp sâu hơn `FullAclDepth` không lưu bản sao kế thừa. FE (cây ở trang Users/Groups) gọi khi mở từng thư mục | View |
| `POST Directory/groups` · `POST Directory/groups/{sam}/members/add|remove` | `{name, description, password}` · `{member, password}` → sai mật khẩu báo ngay; còn lại `JobDto` (`group` = group bị sửa), việc chạy tới khi đồng bộ AD xong | Group.Edit |
| `GET Scan/status` · `GET Scan/runs?pageIndex=1&pageSize=20` | `{progress, totalFolders, users, groups, lastRun}`; `progress.phase` = `Idle/LoadingDirectory/SavingDirectory/ScanningFolders/Finished` · `PagedResponse<ScanRunDto>` mới nhất trước, `pageSize` 1–200 | View |
| `POST Scan/start` · `POST Scan/cancel` | `{serverIds, paths, maxDepth, directoryOnly, useMyAccount, password}`; đang quét → 400 | Scan.Run |
| `GET Scan/schedule` · `PUT Scan/schedule` | `{enabled, days, at "HH:mm", maxDepth, nextRunAt, servers}` · body `{enabled, days, at, maxDepth}` | View · Setting.Manage |
| `GET Scan/report?pageIndex&pageSize&keyword` | phân trang các ACE explicit; `keyword` ~ principal hoặc đầu đường dẫn | View |
| `GET Scan/export?explicitOnly=` | CSV stream (UTF-8 BOM); `false` = mọi thư mục kể cả không có ACE (hàng triệu dòng) | View |
