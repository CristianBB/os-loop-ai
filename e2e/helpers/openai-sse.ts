/**
 * Builds a valid OpenAI-compatible SSE streaming response body.
 * Used by Playwright route handlers to simulate a streamed chat completion.
 */
export function buildOpenAiSseCompletion(text: string): string {
  const chunkSize = 12;
  const lines: string[] = [];

  for (let i = 0; i < text.length; i += chunkSize) {
    const slice = text.slice(i, i + chunkSize);
    lines.push(
      `data: ${JSON.stringify({
        id: 'chatcmpl-e2e',
        object: 'chat.completion.chunk',
        created: Math.floor(Date.now() / 1000),
        model: 'gpt-5.4',
        choices: [
          {
            index: 0,
            delta: { content: slice },
            finish_reason: null,
          },
        ],
      })}`,
    );
    lines.push('');
  }

  // Final chunk with finish_reason
  lines.push(
    `data: ${JSON.stringify({
      id: 'chatcmpl-e2e',
      object: 'chat.completion.chunk',
      created: Math.floor(Date.now() / 1000),
      model: 'gpt-5.4',
      choices: [
        {
          index: 0,
          delta: {},
          finish_reason: 'stop',
        },
      ],
    })}`,
  );
  lines.push('');
  lines.push('data: [DONE]');
  lines.push('');

  return lines.join('\n');
}
