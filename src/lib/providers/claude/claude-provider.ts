import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type {
  LlmProvider,
  LlmProviderCapabilities,
  LlmResponse,
  LlmResponseChunk,
  ToolDefinition,
  ToolCallRequest,
  NormalizedMessage,
  StructuredOutputSchema,
} from '@/types';
import type { ProviderConfig } from '../provider-config';
import { DEFAULT_BASE_URLS } from '../provider-config';
import { ProviderError } from '../provider-error';

const MAX_TOKENS = 32_768;
const __DEV__ = process.env.NODE_ENV === 'development';
const TAG = '%c[LLM:claude]';
const TAG_CSS = 'color:#d97706;font-weight:bold';

export class ClaudeProvider implements LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  private readonly config: ProviderConfig;
  private readonly getApiKey: () => Promise<string>;
  private readonly baseUrl: string;
  private client: Anthropic | null = null;

  constructor(config: ProviderConfig, getApiKey: () => Promise<string>) {
    this.config = config;
    this.getApiKey = getApiKey;
    this.id = config.id;
    this.name = config.model.displayName;
    // SDK prepends /v1 to paths, so strip it from the configured base URL
    const raw = config.baseUrl ?? DEFAULT_BASE_URLS.claude;
    this.baseUrl = raw.endsWith('/v1') ? raw.slice(0, -3) : raw;

    this.capabilities = {
      streaming: config.model.supportsStreaming,
      functionCalling: config.model.supportsFunctionCalling,
      structuredOutput: config.model.supportsStructuredOutput ?? false,
      vision: config.model.supportsVision,
      maxContextTokens: config.model.maxContextTokens,
    };
  }

  private async getClient(): Promise<Anthropic> {
    if (!this.client) {
      const apiKey = await this.getApiKey();
      this.client = new Anthropic({
        apiKey,
        baseURL: this.baseUrl,
        dangerouslyAllowBrowser: true,
        maxRetries: 0,
        timeout: 600_000,
      });
    }
    return this.client;
  }

  async generateResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): Promise<LlmResponse> {
    const client = await this.getClient();
    const claudeMessages = toClaudeMessages(messages);
    const claudeTools = toClaudeTools(tools);

    try {
      const params: Anthropic.MessageCreateParams = {
        model: this.config.model.modelId,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: claudeMessages,
      };

      if (claudeTools.length > 0) {
        params.tools = claudeTools;
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse →', {
        model: params.model,
        system: systemPrompt.slice(0, 200) + (systemPrompt.length > 200 ? '…' : ''),
        messages: claudeMessages,
        tools: claudeTools.map((t) => t.name),
      });

      const response = await client.messages.create(params);
      const result = mapResponse(response);

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse ←', {
        stopReason: result.stopReason,
        textLength: result.textContent?.length ?? 0,
        text: result.textContent?.slice(0, 300) + ((result.textContent?.length ?? 0) > 300 ? '…' : ''),
        toolCalls: result.toolCalls.map((tc) => ({ name: tc.name, args: tc.args })),
      });

      return result;
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse ERROR', err);
      throw this.mapError(err);
    }
  }

  async *generateResponseStream(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk> {
    const client = await this.getClient();
    const claudeMessages = toClaudeMessages(messages);
    const claudeTools = toClaudeTools(tools);

    try {
      const params: Anthropic.MessageCreateParams = {
        model: this.config.model.modelId,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: claudeMessages,
      };

      if (claudeTools.length > 0) {
        params.tools = claudeTools;
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponseStream →', {
        model: params.model,
        system: systemPrompt.slice(0, 200) + (systemPrompt.length > 200 ? '…' : ''),
        messageCount: claudeMessages.length,
        tools: claudeTools.map((t) => t.name),
      });

      const stream = client.messages.stream(params);

      let activeToolCallId = '';
      let stopReason: 'end_turn' | 'tool_use' = 'end_turn';
      let streamedTextLength = 0;

      for await (const event of stream) {
        if (event.type === 'content_block_start') {
          const block = event.content_block;
          if (block.type === 'tool_use') {
            activeToolCallId = block.id;
            yield { type: 'tool_call_start', callId: block.id, name: block.name };
          }
        } else if (event.type === 'content_block_delta') {
          const delta = event.delta;
          if (delta.type === 'text_delta') {
            streamedTextLength += delta.text.length;
            yield { type: 'text_delta', content: delta.text };
          } else if (delta.type === 'input_json_delta') {
            yield { type: 'tool_call_delta', callId: activeToolCallId, argsFragment: delta.partial_json };
          }
        } else if (event.type === 'content_block_stop') {
          if (activeToolCallId) {
            yield { type: 'tool_call_end', callId: activeToolCallId };
            activeToolCallId = '';
          }
        } else if (event.type === 'message_delta') {
          if (event.delta.stop_reason === 'tool_use') {
            stopReason = 'tool_use';
          }
        } else if (event.type === 'message_stop') {
          break;
        }
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponseStream ←', {
        stopReason,
        streamedTextLength,
      });

      yield { type: 'done', stopReason };
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponseStream ERROR', err);
      throw this.mapError(err);
    }
  }

  async generateStructuredResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    outputSchema: StructuredOutputSchema,
  ): Promise<Record<string, unknown>> {
    const client = await this.getClient();
    const claudeMessages = toClaudeMessages(messages);

    if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse →', {
      model: this.config.model.modelId,
      schema: outputSchema.name,
      system: systemPrompt.slice(0, 200) + (systemPrompt.length > 200 ? '…' : ''),
      messages: claudeMessages,
    });

    try {
      const response = await client.messages.parse({
        model: this.config.model.modelId,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: claudeMessages,
        output_config: { format: zodOutputFormat(outputSchema.zodSchema) },
      });

      if (!response.parsed_output) {
        throw new ProviderError({
          code: 'invalid_response',
          message: 'No parsed output in structured response',
          providerId: this.id,
          vendor: 'claude',
        });
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse ←', {
        schema: outputSchema.name,
        result: response.parsed_output,
      });

      return response.parsed_output as Record<string, unknown>;
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse ERROR', err);
      if (err instanceof ProviderError) throw err;
      throw this.mapError(err);
    }
  }

  private mapError(err: unknown): ProviderError {
    if (err instanceof Anthropic.APIError) {
      let code: 'auth' | 'rate_limit' | 'context_length' | 'network' | 'invalid_response' | 'unknown' = 'unknown';
      if (err.status === 401 || err.status === 403) code = 'auth';
      else if (err.status === 429) code = 'rate_limit';
      else if (err.status === 400 && err.message?.includes('context')) code = 'context_length';

      return new ProviderError({
        code,
        message: `Claude API error ${err.status}: ${err.message}`,
        providerId: this.id,
        httpStatus: err.status,
        vendor: 'claude',
        cause: err,
      });
    }

    return new ProviderError({
      code: 'network',
      message: `Network error calling Claude: ${(err as Error).message}`,
      providerId: this.id,
      vendor: 'claude',
      cause: err,
    });
  }
}

// ── Message adapters ────────────────────────────────────────────────

function toClaudeMessages(
  normalized: NormalizedMessage[],
): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = [];

  for (const msg of normalized) {
    if (msg.role === 'system') continue;

    if (msg.role === 'tool_result') {
      const blocks: Anthropic.ToolResultBlockParam[] = [];
      if (msg.toolResults) {
        for (const tr of msg.toolResults) {
          blocks.push({
            type: 'tool_result',
            tool_use_id: tr.callId,
            content: tr.content,
          });
        }
      }
      messages.push({ role: 'user', content: blocks });
      continue;
    }

    if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      const blocks: (Anthropic.TextBlockParam | Anthropic.ToolUseBlockParam)[] = [];
      if (msg.content) {
        blocks.push({ type: 'text', text: msg.content });
      }
      for (const tc of msg.toolCalls) {
        blocks.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.name,
          input: tc.args,
        });
      }
      messages.push({ role: 'assistant', content: blocks });
      continue;
    }

    const role: 'user' | 'assistant' =
      msg.role === 'assistant' ? 'assistant' : 'user';
    messages.push({ role, content: msg.content });
  }

  return messages;
}

function toClaudeTools(tools: ToolDefinition[]): Anthropic.Tool[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
  }));
}

function mapResponse(response: Anthropic.Message): LlmResponse {
  let textContent: string | null = null;
  const toolCalls: ToolCallRequest[] = [];

  for (const block of response.content) {
    if (block.type === 'text') {
      textContent = (textContent ?? '') + block.text;
    } else if (block.type === 'tool_use') {
      toolCalls.push({
        id: block.id,
        name: block.name,
        args: block.input as Record<string, unknown>,
      });
    }
  }

  const stopReason = response.stop_reason === 'tool_use' ? 'tool_use' as const : 'end_turn' as const;
  return { textContent, toolCalls, stopReason };
}
