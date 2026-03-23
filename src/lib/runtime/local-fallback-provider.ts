import type { AgentDecision, LlmTextChunk, PlannerContext } from '@/types';
import type { LlmProvider, LlmProviderCapabilities } from '@/types';

export class LocalFallbackProvider implements LlmProvider {
  readonly id = 'local-fallback';
  readonly name = 'Local fallback';
  readonly capabilities: LlmProviderCapabilities = {
    streaming: true,
    functionCalling: false,
    vision: false,
    maxContextTokens: 8192,
  };

  async *generateStream(context: PlannerContext): AsyncGenerator<LlmTextChunk> {
    yield { content: this.buildResponse(context), done: true };
  }

  async generateDecisions(context: PlannerContext): Promise<AgentDecision[]> {
    return [
      {
        type: 'respond',
        content: this.buildResponse(context),
      },
      {
        type: 'finalize_run',
      },
    ];
  }

  private buildResponse(context: PlannerContext): string {
    const lastUserMessage =
      [...context.recentRawTurns]
        .reverse()
        .find((turn) => turn.role === 'user')
        ?.contentBlocks.find(
          (block): block is Extract<typeof block, { type: 'text' }> =>
            block.type === 'text' && 'text' in block && Boolean(block.text.trim()),
        )?.text ?? '';

    if (!lastUserMessage) {
      return 'Ready when you are.';
    }

    return `I received: ${lastUserMessage}`;
  }
}
