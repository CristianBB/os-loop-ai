import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';

export interface ConversationCompactDeps {
  compact: () => Promise<{ checkpointId: string; messagesCompacted: number }>;
}

export const CONVERSATION_COMPACT_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000209' as UUIDv7,
  name: 'conversation_compact',
  description: 'Compact the current conversation by summarizing older messages into a checkpoint. Use when the conversation is very long.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      checkpointId: { type: 'string' },
      messagesCompacted: { type: 'number' },
    },
    required: ['checkpointId', 'messagesCompacted'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createConversationCompactHandler(deps: ConversationCompactDeps): ToolHandler {
  return {
    manifest: CONVERSATION_COMPACT_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      return await deps.compact();
    },
  };
}
