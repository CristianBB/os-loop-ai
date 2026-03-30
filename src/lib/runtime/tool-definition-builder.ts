import type { ToolDefinition } from '@/types';
import type { ToolRegistry } from '@/lib/tools/tool-registry';

export function buildToolDefinitions(registry: ToolRegistry): ToolDefinition[] {
  return registry.list().map(({ manifest }) => ({
    name: manifest.name,
    description: manifest.description,
    inputSchema: manifest.inputSchema,
  }));
}
