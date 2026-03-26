import type { PolicyRule, PolicyCheckResult } from '@/lib/runtime/policy-engine';

/**
 * Extracts the server name segment from an MCP tool name.
 * Tool names follow: mcp_<serverName>_<toolName>
 */
function extractMcpServerName(toolName: string): string | null {
  if (!toolName.startsWith('mcp_')) return null;
  const rest = toolName.slice(4); // remove 'mcp_'
  const underscoreIdx = rest.indexOf('_');
  if (underscoreIdx === -1) return null;
  return rest.slice(0, underscoreIdx);
}

/**
 * Blocks MCP tools from servers not in the allowlist.
 * Only applies when policySet.mcpServerAllowlist is defined.
 * Keys in the allowlist are context labels; values are arrays of allowed server names.
 * If the wildcard key '*' is present, its values apply to all contexts.
 */
export const mcpServerAllowlistRule: PolicyRule = {
  evaluate(policySet, toolCall) {
    if (!toolCall.name.startsWith('mcp_')) return null;

    const allowlist = policySet?.mcpServerAllowlist;
    if (!allowlist) return null;

    const serverName = extractMcpServerName(toolCall.name);
    if (!serverName) return null;

    // Collect all allowed server names from all context keys
    const allAllowed = new Set<string>();
    for (const names of Object.values(allowlist)) {
      for (const n of names) {
        allAllowed.add(n);
      }
    }

    if (allAllowed.size === 0) return null;

    if (!allAllowed.has(serverName)) {
      return {
        allowed: false,
        requiresApproval: false,
        reason: `MCP server "${serverName}" is not in the allowlist`,
      };
    }

    return null;
  },
};

/**
 * Requires approval for MCP tools matching patterns in mcpToolApprovalRequirements.
 * Keys are tool name prefixes or exact matches; values are booleans.
 */
export const mcpToolApprovalRule: PolicyRule = {
  evaluate(policySet, toolCall) {
    if (!toolCall.name.startsWith('mcp_')) return null;

    const requirements = policySet?.mcpToolApprovalRequirements;
    if (!requirements) return null;

    for (const [pattern, requiresApproval] of Object.entries(requirements)) {
      if (requiresApproval && toolCall.name.startsWith(pattern)) {
        return {
          allowed: true,
          requiresApproval: true,
          reason: `MCP tool "${toolCall.name}" requires approval per policy`,
        };
      }
    }

    return null;
  },
};
