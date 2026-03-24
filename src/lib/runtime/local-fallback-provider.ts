import type { LlmProvider, LlmProviderCapabilities, LlmResponse, LlmResponseChunk, NormalizedMessage, ToolDefinition } from '@/types';

export class LocalFallbackProvider implements LlmProvider {
  readonly id = 'local-fallback';
  readonly name = 'Local fallback';
  readonly capabilities: LlmProviderCapabilities = {
    streaming: true,
    functionCalling: false,
    vision: false,
    maxContextTokens: 8192,
  };

  async generateResponse(
    _systemPrompt: string,
    messages: NormalizedMessage[],
    _tools: ToolDefinition[],
  ): Promise<LlmResponse> {
    return {
      textContent: this.buildResponse(messages),
      toolCalls: [],
      stopReason: 'end_turn',
    };
  }

  async *generateResponseStream(
    _systemPrompt: string,
    messages: NormalizedMessage[],
    _tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk> {
    const content = this.buildResponse(messages);
    const chunkSize = 8;
    for (let i = 0; i < content.length; i += chunkSize) {
      yield { type: 'text_delta', content: content.slice(i, i + chunkSize) };
    }
    yield { type: 'done', stopReason: 'end_turn' };
  }

  private buildResponse(messages: NormalizedMessage[]): string {
    const lastUserMessage = [...messages]
      .reverse()
      .find((m) => m.role === 'user')
      ?.content ?? '';

    if (!lastUserMessage) {
      return 'Ready when you are.';
    }

    return `I received: ${lastUserMessage}`;
  }
}
