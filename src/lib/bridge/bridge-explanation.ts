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
    'The bridge connects over HTTP to 127.0.0.1 on a single configured port. The default is 47832, and both the bridge app and the web app can change it. ' +
    'The web runtime persists that configured port and uses it directly for health checks, handshake, and reconnect attempts — there is no port scanning. ' +
    'This applies to both development and production. This is expected behavior, not a security concern.',

  systemToolCapabilities:
    'When the bridge is connected with the system_tools capability, OS Loop AI can discover installed developer tools, ' +
    'install new tools via the OS package manager, and execute commands on the local system. ' +
    'All installation and execution actions require explicit user authorization.',

  authorizationNote:
    'System tool installation and command execution are privileged operations. ' +
    'The agent must always request user approval before performing these actions. ' +
    'The runtime policy engine enforces this gate automatically.',

  recipeInstallNote:
    'OS Loop AI maintains a curated catalog of install recipes for known developer tools. ' +
    'When the bridge is connected with the tool_install_recipes capability, the agent resolves a recipe first ' +
    'using system_list_install_recipes and system_resolve_install_recipe. ' +
    'Recipes are platform-aware, architecture-aware, and select the best available package manager automatically. ' +
    'The resolved command is passed to system_install_tool with installSource set to recipe. ' +
    'Recipe-based installs still require explicit user authorization.',

  customInstallNote:
    'For tools not in the curated recipe catalog, the agent may propose a custom install command ' +
    'based on its knowledge of the user\'s operating system and available package managers. ' +
    'Custom installs use installSource set to custom. ' +
    'The approval UI shows an elevated warning for agent-proposed commands since they are not from a curated recipe. ' +
    'Both recipe and custom installs require explicit user authorization.',
} as const;

export type BridgeExplanationKey = keyof typeof BRIDGE_EXPLANATION;
