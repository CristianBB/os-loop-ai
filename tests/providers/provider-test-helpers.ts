import type { PlannerContext, ConversationMessage } from '@/types';

export const FAKE_API_KEY = 'sk-test-000-fake-key';

export function makeFakeGetApiKey(): () => Promise<string> {
  return async () => FAKE_API_KEY;
}

export function makePlannerContext(
  overrides: Partial<PlannerContext> = {},
): PlannerContext {
  return {
    systemPreamble: 'You are a helpful assistant.',
    policies: 'Be concise.',
    userModel: 'The user is a developer.',
    toolSummaries: [
      { id: 'tool-1', name: 'web_search', description: 'Search the web' },
    ],
    skillSummaries: [
      {
        id: 'skill-1',
        name: 'summarize',
        description: 'Summarize text',
        capabilities: ['text'],
      },
    ],
    checkpointSummaries: [],
    retrievedMemories: [],
    recentRawTurns: [
      makeUserMessage('Hello, can you help me?'),
      makeAssistantMessage('Of course! How can I help?'),
      makeUserMessage('Write a function that adds two numbers.'),
    ],
    activeObjective: 'Help the user write code.',
    ...overrides,
  };
}

export function makeUserMessage(text: string): ConversationMessage {
  return {
    id: `msg-${Math.random().toString(36).slice(2, 10)}` as ConversationMessage['id'],
    sessionId: 'session-001' as ConversationMessage['sessionId'],
    role: 'user',
    contentBlocks: [{ type: 'text' as const, text }],
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: '2025-01-01T00:00:00.000Z' as ConversationMessage['createdAt'],
    updatedAt: '2025-01-01T00:00:00.000Z' as ConversationMessage['updatedAt'],
    linkedRunId: null,
  };
}

export function makeAssistantMessage(text: string): ConversationMessage {
  return {
    id: `msg-${Math.random().toString(36).slice(2, 10)}` as ConversationMessage['id'],
    sessionId: 'session-001' as ConversationMessage['sessionId'],
    role: 'assistant',
    contentBlocks: [{ type: 'text' as const, text }],
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: '2025-01-01T00:00:00.000Z' as ConversationMessage['createdAt'],
    updatedAt: '2025-01-01T00:00:00.000Z' as ConversationMessage['updatedAt'],
    linkedRunId: null,
  };
}

/** Build a ReadableStream that emits SSE-formatted text chunks. */
export function makeSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (index < chunks.length) {
        controller.enqueue(encoder.encode(chunks[index]));
        index++;
      } else {
        controller.close();
      }
    },
  });
}

/** Build the SSE text for a single event with data field. */
export function sseEvent(data: string, event?: string): string {
  let result = '';
  if (event) result += `event: ${event}\n`;
  result += `data: ${data}\n\n`;
  return result;
}
