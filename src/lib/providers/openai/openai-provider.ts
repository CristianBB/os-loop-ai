import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import type {
  LlmProvider,
  LlmProviderCapabilities,
  LlmResponse,
  LlmResponseChunk,
  ToolDefinition,
  ToolCallRequest,
  NormalizedMessage,
  VoiceInputCapability,
  VoiceOutputCapability,
  RealtimeConversationCapability,
  RealtimeConfig,
  RealtimeSession,
  StructuredOutputSchema,
} from '@/types';
import type { ProviderConfig } from '../provider-config';
import { DEFAULT_BASE_URLS } from '../provider-config';
import { ProviderError } from '../provider-error';

const __DEV__ = process.env.NODE_ENV === 'development';
const TAG = '%c[LLM:openai]';
const TAG_CSS = 'color:#10a37f;font-weight:bold';

export class OpenAiProvider implements LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  private readonly config: ProviderConfig;
  private readonly getApiKey: () => Promise<string>;
  private readonly baseUrl: string;
  private client: OpenAI | null = null;

  constructor(config: ProviderConfig, getApiKey: () => Promise<string>) {
    this.config = config;
    this.getApiKey = getApiKey;
    this.id = config.id;
    this.name = config.model.displayName;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URLS.openai;

    const voiceInput = this.createVoiceInput();
    const voiceOutput = this.createVoiceOutput();
    const realtimeConversation = this.createRealtimeConversation();

    this.capabilities = {
      streaming: config.model.supportsStreaming,
      functionCalling: config.model.supportsFunctionCalling,
      structuredOutput: config.model.supportsStructuredOutput ?? false,
      vision: config.model.supportsVision,
      maxContextTokens: config.model.maxContextTokens,
      voiceInput,
      voiceOutput,
      realtimeConversation,
    };
  }

  private async getClient(): Promise<OpenAI> {
    if (!this.client) {
      const apiKey = await this.getApiKey();
      this.client = new OpenAI({
        apiKey,
        baseURL: this.baseUrl,
        dangerouslyAllowBrowser: true,
        maxRetries: 0,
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
    const oaiMessages = toOaiMessages([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    try {
      const params: OpenAI.ChatCompletionCreateParams = {
        model: this.config.model.modelId,
        messages: oaiMessages,
      };

      if (tools.length > 0) {
        params.tools = toOaiTools(tools);
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse →', {
        model: params.model,
        messages: oaiMessages,
        tools: tools.map((t) => t.name),
      });

      const response = await client.chat.completions.create(params);
      const choice = response.choices[0];
      if (!choice) {
        throw new ProviderError({
          code: 'invalid_response',
          message: 'No choices in OpenAI response',
          providerId: this.id,
          vendor: 'openai',
        });
      }

      const toolCalls: ToolCallRequest[] = (choice.message.tool_calls ?? []).map((tc) => ({
        id: tc.id,
        name: tc.function.name,
        args: JSON.parse(tc.function.arguments),
      }));

      const stopReason = choice.finish_reason === 'tool_calls' ? 'tool_use' as const : 'end_turn' as const;
      const result = { textContent: choice.message.content, toolCalls, stopReason };

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse ←', {
        stopReason: result.stopReason,
        textLength: result.textContent?.length ?? 0,
        text: result.textContent?.slice(0, 300) + ((result.textContent?.length ?? 0) > 300 ? '…' : ''),
        toolCalls: result.toolCalls.map((tc) => ({ name: tc.name, args: tc.args })),
      });

      return result;
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse ERROR', err);
      if (err instanceof ProviderError) throw err;
      throw this.mapError(err);
    }
  }

  async *generateResponseStream(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk> {
    const client = await this.getClient();
    const oaiMessages = toOaiMessages([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    try {
      const params: OpenAI.ChatCompletionCreateParams = {
        model: this.config.model.modelId,
        messages: oaiMessages,
        stream: true,
      };

      if (tools.length > 0) {
        params.tools = toOaiTools(tools);
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponseStream →', {
        model: params.model,
        messageCount: oaiMessages.length,
        tools: tools.map((t) => t.name),
      });

      const stream = await client.chat.completions.create(params);

      const toolCallIds = new Map<number, string>();
      let stopReason: 'end_turn' | 'tool_use' = 'end_turn';
      let streamedTextLength = 0;

      for await (const chunk of stream as AsyncIterable<OpenAI.ChatCompletionChunk>) {
        const choice = chunk.choices[0];
        if (!choice) continue;

        if (choice.delta.content) {
          streamedTextLength += choice.delta.content.length;
          yield { type: 'text_delta', content: choice.delta.content };
        }

        if (choice.delta.tool_calls) {
          for (const tc of choice.delta.tool_calls) {
            if (tc.id) {
              toolCallIds.set(tc.index, tc.id);
              yield { type: 'tool_call_start', callId: tc.id, name: tc.function?.name ?? '' };
            }
            if (tc.function?.arguments) {
              const callId = toolCallIds.get(tc.index) ?? '';
              yield { type: 'tool_call_delta', callId, argsFragment: tc.function.arguments };
            }
          }
        }

        if (choice.finish_reason !== null) {
          if (choice.finish_reason === 'tool_calls') {
            stopReason = 'tool_use';
          }
          for (const callId of toolCallIds.values()) {
            yield { type: 'tool_call_end', callId };
          }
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
    const oaiMessages = toOaiMessages([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse →', {
      model: this.config.model.modelId,
      schema: outputSchema.name,
      messages: oaiMessages,
    });

    try {
      const response = await client.chat.completions.parse({
        model: this.config.model.modelId,
        messages: oaiMessages,
        response_format: zodResponseFormat(outputSchema.zodSchema, outputSchema.name),
      });

      const parsed = response.choices[0]?.message?.parsed;
      if (!parsed) {
        throw new ProviderError({
          code: 'invalid_response',
          message: 'No parsed output in structured response',
          providerId: this.id,
          vendor: 'openai',
        });
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse ←', {
        schema: outputSchema.name,
        result: parsed,
      });

      return parsed as Record<string, unknown>;
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse ERROR', err);
      if (err instanceof ProviderError) throw err;
      throw this.mapError(err);
    }
  }

  private mapError(err: unknown): ProviderError {
    if (err instanceof OpenAI.APIError) {
      let code: 'auth' | 'rate_limit' | 'context_length' | 'network' | 'invalid_response' | 'unknown' = 'unknown';
      if (err.status === 401 || err.status === 403) code = 'auth';
      else if (err.status === 429) code = 'rate_limit';
      else if (err.status === 400 && err.message?.includes('context')) code = 'context_length';

      return new ProviderError({
        code,
        message: `OpenAI API error ${err.status}: ${err.message}`,
        providerId: this.id,
        httpStatus: err.status ?? undefined,
        vendor: 'openai',
        cause: err,
      });
    }

    return new ProviderError({
      code: 'network',
      message: `Network error calling OpenAI: ${(err as Error).message}`,
      providerId: this.id,
      vendor: 'openai',
      cause: err,
    });
  }

  private createVoiceInput(): VoiceInputCapability {
    const provider = this;
    return {
      supportedFormats: ['audio/webm', 'audio/mp4', 'audio/wav', 'audio/mpeg'],
      async transcribe(audio: Blob): Promise<string> {
        const client = await provider.getClient();
        const file = new File([audio], 'audio.webm', { type: audio.type || 'audio/webm' });
        const result = await client.audio.transcriptions.create({
          file,
          model: 'whisper-1',
        });
        return result.text;
      },
    };
  }

  private createVoiceOutput(): VoiceOutputCapability {
    const provider = this;
    return {
      supportedVoices: ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'],
      async synthesize(text: string, voice: string): Promise<Blob> {
        const client = await provider.getClient();
        const response = await client.audio.speech.create({
          model: 'tts-1',
          input: text,
          voice: voice as 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer',
        });
        const arrayBuffer = await response.arrayBuffer();
        return new Blob([arrayBuffer], { type: 'audio/mpeg' });
      },
    };
  }

  private createRealtimeConversation(): RealtimeConversationCapability {
    const getApiKey = this.getApiKey;
    const providerId = this.id;
    return {
      async connect(config: RealtimeConfig): Promise<RealtimeSession> {
        const apiKey = await getApiKey();
        const wsUrl = `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(config.model)}`;

        const ws = new WebSocket(wsUrl, [
          'openai-insecure-api-key',
          apiKey,
          'openai-beta',
          'realtime=v1',
        ]);

        return new Promise<RealtimeSession>((resolve, reject) => {
          ws.onopen = () => {
            ws.send(
              JSON.stringify({
                type: 'session.update',
                session: {
                  instructions: config.instructions,
                  voice: config.voice,
                  turn_detection: { type: 'server_vad' },
                },
              }),
            );

            const audioCallbacks: Array<(audio: Blob) => void> = [];
            const transcriptCallbacks: Array<(text: string) => void> = [];
            const interruptionCallbacks: Array<() => void> = [];

            ws.onmessage = (event) => {
              const msg = JSON.parse(String(event.data)) as {
                type: string;
                delta?: string;
                transcript?: string;
              };

              switch (msg.type) {
                case 'response.audio.delta':
                  if (msg.delta) {
                    const binary = atob(msg.delta);
                    const bytes = new Uint8Array(binary.length);
                    for (let i = 0; i < binary.length; i++) {
                      bytes[i] = binary.charCodeAt(i);
                    }
                    const blob = new Blob([bytes], { type: 'audio/pcm' });
                    audioCallbacks.forEach((cb) => cb(blob));
                  }
                  break;

                case 'response.audio_transcript.delta':
                  if (msg.transcript) {
                    transcriptCallbacks.forEach((cb) => cb(msg.transcript!));
                  }
                  break;

                case 'input_audio_buffer.speech_started':
                  ws.send(JSON.stringify({ type: 'response.cancel' }));
                  interruptionCallbacks.forEach((cb) => cb());
                  break;
              }
            };

            const session: RealtimeSession = {
              send(audio: Blob) {
                const reader = new FileReader();
                reader.onload = () => {
                  const base64 = (reader.result as string).split(',')[1];
                  ws.send(
                    JSON.stringify({
                      type: 'input_audio_buffer.append',
                      audio: base64,
                    }),
                  );
                };
                reader.readAsDataURL(audio);
              },
              onAudio(callback) {
                audioCallbacks.push(callback);
              },
              onTranscript(callback) {
                transcriptCallbacks.push(callback);
              },
              onInterruption(callback) {
                interruptionCallbacks.push(callback);
              },
              close() {
                ws.send(JSON.stringify({ type: 'input_audio_buffer.clear' }));
                ws.close();
              },
            };

            resolve(session);
          };

          ws.onerror = (event) => {
            reject(
              new ProviderError({
                code: 'network',
                message: `WebSocket connection failed: ${String(event)}`,
                providerId: providerId,
                vendor: 'openai',
              }),
            );
          };
        });
      },
    };
  }
}

// ── Message adapters ────────────────────────────────────────────────

function toOaiMessages(
  normalized: NormalizedMessage[],
): OpenAI.ChatCompletionMessageParam[] {
  return normalized.map((msg) => {
    if (msg.role === 'tool_result') {
      if (msg.toolResults && msg.toolResults.length > 0) {
        return {
          role: 'tool' as const,
          content: msg.toolResults.map((tr) => tr.content).join('\n'),
          tool_call_id: msg.toolResults[0].callId,
        };
      }
      return { role: 'tool' as const, content: msg.content, tool_call_id: '' };
    }

    if (msg.role === 'system') {
      return { role: 'system' as const, content: msg.content };
    }

    if (msg.role === 'assistant') {
      const oai: OpenAI.ChatCompletionAssistantMessageParam = {
        role: 'assistant',
        content: msg.content,
      };
      if (msg.toolCalls && msg.toolCalls.length > 0) {
        oai.tool_calls = msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function' as const,
          function: { name: tc.name, arguments: JSON.stringify(tc.args) },
        }));
      }
      return oai;
    }

    return { role: 'user' as const, content: msg.content };
  });
}

function toOaiTools(tools: ToolDefinition[]): OpenAI.ChatCompletionTool[] {
  return tools.map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: t.inputSchema,
    },
  }));
}
