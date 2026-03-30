// --- Normalized Message (provider-agnostic conversation format) ---

export interface NormalizedMessage {
  role: 'system' | 'user' | 'assistant' | 'tool_result';
  content: string;
  toolCalls?: Array<{ id: string; name: string; args: Record<string, unknown> }>;
  toolResults?: Array<{ callId: string; content: string }>;
}

// --- Provider-agnostic tool definition for LLM calls ---

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

// --- What the LLM returns when calling a tool ---

export interface ToolCallRequest {
  id: string;       // provider-assigned call ID
  name: string;
  args: Record<string, unknown>;
}

// --- What we feed back after execution ---

export interface ToolCallResult {
  callId: string;
  content: string;
  isError: boolean;
}

// --- Streaming chunks from provider ---

export type LlmResponseChunk =
  | { type: 'text_delta'; content: string }
  | { type: 'tool_call_start'; callId: string; name: string }
  | { type: 'tool_call_delta'; callId: string; argsFragment: string }
  | { type: 'tool_call_end'; callId: string }
  | { type: 'done'; stopReason: 'end_turn' | 'tool_use' };

// --- Non-streaming response ---

export interface LlmResponse {
  textContent: string | null;
  toolCalls: ToolCallRequest[];
  stopReason: 'end_turn' | 'tool_use';
}

// --- Structured Output ---

import type { ZodType } from 'zod';

export interface StructuredOutputSchema {
  name: string;
  description?: string;
  zodSchema: ZodType;
}

// --- LLM Provider ---

export interface LlmProviderCapabilities {
  streaming: boolean;
  functionCalling: boolean;
  structuredOutput: boolean;
  vision: boolean;
  maxContextTokens: number;
  voiceInput?: VoiceInputCapability;
  voiceOutput?: VoiceOutputCapability;
  realtimeConversation?: RealtimeConversationCapability;
}

export interface LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  generateResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): Promise<LlmResponse>;

  generateResponseStream(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk>;

  generateStructuredResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    outputSchema: StructuredOutputSchema,
  ): Promise<Record<string, unknown>>;
}

// --- Voice capabilities ---

export interface VoiceInputCapability {
  readonly supportedFormats: string[];
  transcribe(audio: Blob): Promise<string>;
}

export interface VoiceOutputCapability {
  readonly supportedVoices: string[];
  synthesize(text: string, voice: string): Promise<Blob>;
}

export interface RealtimeConfig {
  voice: string;
  model: string;
  instructions: string;
}

export interface RealtimeSession {
  send(audio: Blob): void;
  onAudio: (callback: (audio: Blob) => void) => void;
  onTranscript: (callback: (text: string) => void) => void;
  onInterruption: (callback: () => void) => void;
  close(): void;
}

export interface RealtimeConversationCapability {
  connect(config: RealtimeConfig): Promise<RealtimeSession>;
}

// --- Embedding provider ---

export interface EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;

  initialize?(): Promise<void>;
  embed(text: string): Promise<Float32Array>;
  embedBatch(texts: string[]): Promise<Float32Array[]>;
}

export interface EmbeddingRequest {
  text: string;
  texts: string[] | null;
}

export interface EmbeddingResponse {
  embedding: Float32Array | null;
  embeddings: Float32Array[] | null;
}
