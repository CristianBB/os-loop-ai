import type {
  LlmProvider,
  LlmProviderCapabilities,
  LlmTextChunk,
  PlannerContext,
  AgentDecision,
  VoiceInputCapability,
  VoiceOutputCapability,
  RealtimeConversationCapability,
  RealtimeConfig,
  RealtimeSession,
} from '@/types';
import type { ProviderConfig } from '../provider-config';
import { DEFAULT_BASE_URLS } from '../provider-config';
import { ProviderError, classifyHttpError } from '../provider-error';
import { plannerContextToMessages, DECISION_ARRAY_SCHEMA } from '../context-mapper';
import type { NormalizedMessage } from '../context-mapper';
import { parseDecisionsFromJson } from '../response-parser';
import { readSseStream } from '../sse-reader';

// --- Vendor-local types (not exported) ---

interface OaiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: OaiToolCall[];
  tool_call_id?: string;
}

interface OaiToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface OaiStreamChunk {
  choices: Array<{
    delta: { content?: string; tool_calls?: OaiToolCall[] };
    finish_reason: string | null;
  }>;
}

// --- Provider ---

export class OpenAiProvider implements LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  private readonly config: ProviderConfig;
  private readonly getApiKey: () => Promise<string>;
  private readonly baseUrl: string;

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
      vision: config.model.supportsVision,
      maxContextTokens: config.model.maxContextTokens,
      voiceInput,
      voiceOutput,
      realtimeConversation,
    };
  }

  async *generateStream(context: PlannerContext): AsyncGenerator<LlmTextChunk> {
    const apiKey = await this.getApiKey();
    const messages = toOaiMessages(plannerContextToMessages(context));

    const response = await this.fetchWithErrorHandling(
      `${this.baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model.modelId,
          messages,
          stream: true,
        }),
      },
    );

    if (!response.body) {
      throw new ProviderError({
        code: 'network',
        message: 'Response body is null',
        providerId: this.id,
        vendor: 'openai',
      });
    }

    for await (const event of readSseStream(response.body)) {
      const chunk = JSON.parse(event.data) as OaiStreamChunk;
      const choice = chunk.choices[0];
      if (!choice) continue;

      const content = choice.delta.content ?? '';
      const done = choice.finish_reason !== null;

      if (content || done) {
        yield { content, done };
      }
    }
  }

  async generateDecisions(context: PlannerContext): Promise<AgentDecision[]> {
    const apiKey = await this.getApiKey();
    const messages = toOaiMessages(plannerContextToMessages(context));

    const response = await this.fetchWithErrorHandling(
      `${this.baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model.modelId,
          messages,
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'decisions',
              schema: DECISION_ARRAY_SCHEMA,
            },
          },
        }),
      },
    );

    const body = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };

    const raw = body.choices[0]?.message?.content;
    if (!raw) {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'No content in OpenAI response',
        providerId: this.id,
        vendor: 'openai',
      });
    }

    return parseDecisionsFromJson(raw, this.id);
  }

  private async fetchWithErrorHandling(
    url: string,
    init: RequestInit,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(url, init);
    } catch (err) {
      throw new ProviderError({
        code: 'network',
        message: `Network error calling OpenAI: ${(err as Error).message}`,
        providerId: this.id,
        vendor: 'openai',
        cause: err,
      });
    }

    if (!response.ok) {
      const bodyText = await response.text();
      const code = classifyHttpError(response.status, bodyText, 'openai');
      throw new ProviderError({
        code,
        message: `OpenAI API error ${response.status}: ${bodyText.slice(0, 500)}`,
        providerId: this.id,
        httpStatus: response.status,
        vendor: 'openai',
      });
    }

    return response;
  }

  private createVoiceInput(): VoiceInputCapability {
    const getApiKey = this.getApiKey;
    const fetchWithErrors = this.fetchWithErrorHandling.bind(this);
    const baseUrl = this.baseUrl;
    return {
      supportedFormats: ['audio/webm', 'audio/mp4', 'audio/wav', 'audio/mpeg'],
      async transcribe(audio: Blob): Promise<string> {
        const apiKey = await getApiKey();
        const formData = new FormData();
        formData.append('file', audio, 'audio.webm');
        formData.append('model', 'whisper-1');

        const response = await fetchWithErrors(
          `${baseUrl}/audio/transcriptions`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}` },
            body: formData,
          },
        );

        const result = (await response.json()) as { text: string };
        return result.text;
      },
    };
  }

  private createVoiceOutput(): VoiceOutputCapability {
    const getApiKey = this.getApiKey;
    const fetchWithErrors = this.fetchWithErrorHandling.bind(this);
    const baseUrl = this.baseUrl;
    return {
      supportedVoices: ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'],
      async synthesize(text: string, voice: string): Promise<Blob> {
        const apiKey = await getApiKey();

        const response = await fetchWithErrors(
          `${baseUrl}/audio/speech`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: 'tts-1',
              input: text,
              voice,
            }),
          },
        );

        return response.blob();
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

function toOaiMessages(normalized: NormalizedMessage[]): OaiMessage[] {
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

    const oai: OaiMessage = {
      role: msg.role as 'system' | 'user' | 'assistant',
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
  });
}
