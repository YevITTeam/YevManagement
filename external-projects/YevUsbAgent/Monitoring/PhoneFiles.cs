using MediaDevices;

namespace YevUsbAgent;

// Files written onto an allowed phone over MTP. MTP only signals objects appearing on the phone, so copies off it
// are not seen, and files the phone itself creates while plugged in (photos) are logged too.
internal sealed class PhoneFiles : IDisposable
{
    private readonly MediaDevice _device;
    private readonly Guid _sessionId;
    private readonly EventQueue _queue;

    private PhoneFiles(MediaDevice device, Guid sessionId, EventQueue queue)
    {
        _device = device;
        _sessionId = sessionId;
        _queue = queue;
        _device.ObjectAdded += OnAdded;
    }

    // Null while the phone is not in file-transfer mode or its MTP node is still starting; the caller retries.
    public static PhoneFiles? Attach(IReadOnlyCollection<string> nodes, Guid sessionId, EventQueue queue, ILogger logger)
    {
        MediaDevice? match = null;
        try
        {
            foreach (var device in MediaDevice.GetDevices())
            {
                // DeviceId is the interface path and readable before Connect; PnPDeviceID throws "Not connected".
                if (match == null && nodes.Contains(InstanceId(device.DeviceId), StringComparer.OrdinalIgnoreCase)) match = device;
                else device.Dispose();
            }
            if (match == null) return null;
            match.Connect();
            return new PhoneFiles(match, sessionId, queue);
        }
        // The library surfaces COM failures of an unplugged or busy phone as assorted exception types.
        catch (Exception ex)
        {
            match?.Dispose();
            logger.LogWarning("Could not watch phone files: {Message}", ex.Message);
            return null;
        }
    }

    // "\\?\usb#vid_x&pid_y&mi_00#6&abc&0&0000#{guid}" -> "usb\vid_x&pid_y&mi_00\6&abc&0&0000", the PnP id of the node.
    private static string InstanceId(string devicePath)
    {
        var path = devicePath.StartsWith(@"\\?\", StringComparison.Ordinal) ? devicePath[4..] : devicePath;
        var guid = path.LastIndexOf("#{", StringComparison.Ordinal);
        return (guid < 0 ? path : path[..guid]).Replace('#', '\\');
    }

    private void OnAdded(object? sender, ObjectAddedEventArgs e)
    {
        if (e.ObjectContentType is ContentType.Folder or ContentType.FunctionalObject) return;
        var path = string.IsNullOrEmpty(e.ObjectFullFileName) ? e.ObjectName : e.ObjectFullFileName;
        if (string.IsNullOrEmpty(path)) return;
        var id = e.ObjectPersistentUniqueId;

        // The size query goes back to the device; keep it off the WPD callback thread.
        Task.Run(() => _queue.Enqueue(new AgentEvent
        {
            Type = EventTypes.File,
            SessionId = _sessionId,
            EventId = Guid.NewGuid(),
            Action = FileActions.Created,
            FilePath = path,
            SizeBytes = SizeOf(id)
        }));
    }

    private long? SizeOf(string? id)
    {
        try { return id == null ? null : (long?)_device.GetFileSystemInfoFromPersistentUniqueId(id)?.Length; }
        catch (Exception) { return null; }
    }

    public void Dispose()
    {
        _device.ObjectAdded -= OnAdded;
        try { _device.Disconnect(); }
        catch (Exception) { }
        _device.Dispose();
    }
}
