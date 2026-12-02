using Microsoft.Extensions.Hosting.WindowsServices;
using YevUsbAgent;

// Started by the service manager (or with --run for debugging) the exe is the agent; otherwise it is the installer.
if (!WindowsServiceHelpers.IsWindowsService() && !args.Contains("--run"))
    return Installer.Run(args);

var builder = Host.CreateApplicationBuilder(new HostApplicationBuilderSettings
{
    Args = args,
    // A Windows service starts in System32; settings must come from the install folder.
    ContentRootPath = AppContext.BaseDirectory
});

builder.Services.AddWindowsService(options => options.ServiceName = "YevUsbAgent");
builder.Services.Configure<AgentOptions>(builder.Configuration.GetSection("Agent"));
builder.Services.PostConfigure<AgentOptions>(o => o.ApiKey = AgentSecret.Reveal(o.ApiKey));
var dataDir = (builder.Configuration.GetSection("Agent").Get<AgentOptions>() ?? new AgentOptions()).ResolveDataDir();
builder.Services.AddSingleton(new EventQueue(dataDir));
builder.Services.AddSingleton(new PolicyStore(dataDir));
builder.Services.AddSingleton<Updater>();
builder.Services.AddHostedService<Lifecycle>();
builder.Services.AddHostedService<UsbMonitor>();
builder.Services.AddHostedService<BluetoothMonitor>();
builder.Services.AddSingleton<Uploader>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<Uploader>());
builder.Services.AddHostedService<PolicySync>();

builder.Build().Run();
return 0;
