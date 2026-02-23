/**
 * services/openaiService.ts
 *
 * Thin wrapper around the OpenAI Node SDK.
 * Using the streaming API so we can forward chunks to clients in real-time
 * via Socket.io rather than waiting for the entire response.
 */

import OpenAI from "openai";
import { env } from "../config/env";

const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export const openaiService = {
  /**
   * Creates a streaming chat completion.
   *
   * Usage:
   *   const stream = await openaiService.streamChat(messages, model);
   *   for await (const chunk of stream) {
   *     const delta = chunk.choices[0]?.delta?.content ?? '';
   *     // emit delta to client
   *   }
   */
  async streamChat(messages: ChatMessage[], model: string) {
    return openai.chat.completions.create({
      model,
      messages,
      stream: true,
      temperature: 0.7,
      max_tokens: 4096,
    });
  },

  /**
   * Generates a short title (≤ 6 words) for a conversation based on its
   * first user message.  Uses a non-streaming call for simplicity.
   */
  async generateTitle(firstUserMessage: string): Promise<string> {
    try {
      const resp = await openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "system",
            content:
              "Generate a concise title (max 6 words) for a conversation that starts with the following message. Reply with ONLY the title, no quotes.",
          },
          { role: "user", content: firstUserMessage },
        ],
        max_tokens: 20,
        temperature: 0.5,
      });

      return resp.choices[0]?.message?.content?.trim() ?? "New Conversation";
    } catch {
      return "New Conversation";
    }
  },
};
