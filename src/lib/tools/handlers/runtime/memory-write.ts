import type { ToolManifest, UUIDv7, IsoDateString, MemoryCategory, MemoryCandidateExtraction, EmbeddingProvider } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { MemoryEntryRepository } from '@/lib/db/repositories/interfaces';
import { acceptAndPersistMemory } from '@/lib/memory/memory-write-service';

export interface MemoryWriteDeps {
  agentId: UUIDv7;
  sessionId: UUIDv7;
  embeddingProvider: EmbeddingProvider;
  memoryRepo: MemoryEntryRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export const MEMORY_WRITE_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000202' as UUIDv7,
  name: 'memory_write',
  description:
    'Write a general-purpose memory. ONLY for facts that do NOT belong in any agent document (episodic events, world knowledge, contextual notes). For user info, agent identity, or personality — use self_modify_document instead.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      category: {
        type: 'string',
        enum: ['episodic', 'semantic', 'user', 'checkpoint'],
        description: 'Memory category',
      },
      content: {
        type: 'string',
        description: 'The content to remember',
      },
      metadata: {
        type: 'object',
        additionalProperties: true,
        description: 'Optional metadata about the memory',
      },
    },
    required: ['category', 'content', 'metadata'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      memoryId: { type: 'string' },
      category: { type: 'string' },
    },
    required: ['memoryId', 'category'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createMemoryWriteHandler(deps: MemoryWriteDeps): ToolHandler {
  return {
    manifest: MEMORY_WRITE_MANIFEST,
    async execute(args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      const category = args.category as MemoryCategory;
      const content = args.content as string;

      const candidate: MemoryCandidateExtraction = {
        sessionId: deps.sessionId,
        messageId: deps.idGen(),
        category,
        content,
        confidence: 0.8,
        importance: 0.7,
      };

      const entry = await acceptAndPersistMemory(
        candidate,
        deps.agentId,
        deps.embeddingProvider,
        deps.memoryRepo,
        deps.idGen,
        deps.tsGen,
      );

      return { memoryId: entry.id, category };
    },
  };
}
