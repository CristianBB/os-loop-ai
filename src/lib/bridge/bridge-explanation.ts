export const BRIDGE_EXPLANATION = {
  whatItIs:
    'The OS Loop Bridge is a lightweight desktop companion app that extends OS Loop AI beyond browser sandboxing. ' +
    'It runs locally on the user\'s machine and communicates with the web app over a secure local connection.',

  whenUseful: [
    'MCP servers that use stdio transport or non-CORS-compatible endpoints — the bridge proxies these connections so they work from the browser.',
    'Long-running tasks that need the device to stay awake — bridge awake mode prevents the OS from sleeping during execution.',
    'Filesystem operations that benefit from native access — bridge filesystem avoids repeated browser permission prompts.',
    'System tool discovery — the bridge can scan the local system for installed developer tools and report their versions and locations.',
    'Tool installation — with user authorization, the bridge can install system tools via the OS package manager.',
    'Command execution — with user authorization, the bridge can execute local commands and stream their output.',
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

  systemToolCapabilities:
    'When the bridge is connected with the system_tools capability, OS Loop AI can discover installed developer tools, ' +
    'install new tools via the OS package manager, and execute commands on the local system. ' +
    'All installation and execution actions require explicit user authorization.',

  authorizationNote:
    'System tool installation and command execution are privileged operations. ' +
    'The agent must always request user approval before performing these actions. ' +
    'The runtime policy engine enforces this gate automatically.',
} as const;

export type BridgeExplanationKey = keyof typeof BRIDGE_EXPLANATION;
