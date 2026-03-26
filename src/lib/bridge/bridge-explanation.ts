export const BRIDGE_EXPLANATION = {
  whatItIs:
    'The OS Loop Bridge is a lightweight desktop companion app that extends OS Loop AI beyond browser sandboxing. ' +
    'It runs locally on the user\'s machine and communicates with the web app over a secure local connection.',

  whenUseful: [
    'MCP servers that use stdio transport or non-CORS-compatible endpoints — the bridge proxies these connections so they work from the browser.',
    'Long-running tasks that need the device to stay awake — bridge awake mode prevents the OS from sleeping during execution.',
    'Scheduled tasks that need stronger persistence — bridge scheduler survives browser tab closure and system restarts.',
    'Filesystem operations that benefit from native access — bridge filesystem avoids repeated browser permission prompts.',
  ],

  installationNote:
    'The bridge is optional. Many tasks work fine without it. ' +
    'When the bridge is needed, use the bridge_get_download_link tool to provide the correct download URL for the user\'s operating system. ' +
    'Do not hardcode download URLs in your responses.',

  launchNote:
    'If the bridge is installed but not running, use the bridge_open_app tool to launch it via the osloop:// custom protocol. ' +
    'After launching, the web app will detect the bridge automatically.',

  localhostNote:
    'During development on localhost, the bridge connects over HTTP to 127.0.0.1 on ports 46321-46330. ' +
    'In production, the same local discovery mechanism is used. This is expected behavior, not a security concern.',
} as const;

export type BridgeExplanationKey = keyof typeof BRIDGE_EXPLANATION;
