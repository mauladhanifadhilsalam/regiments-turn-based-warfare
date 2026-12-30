import { FinishReason, GenerateContentResponse, GoogleGenAI, ThinkingLevel } from '@google/genai';
import { ThinkingLevelSetting } from '../game/types';
import { DEFAULT_THINKING_LEVEL } from './models';
import { AiSession, AiSessionOptions, outOfTokens, shortReason } from './session';

/** Our thinking level setting as the Gemini SDK's enum. */
const GEMINI_THINKING: Record<ThinkingLevelSetting, ThinkingLevel> = {
  low: ThinkingLevel.LOW,
  medium: ThinkingLevel.MEDIUM,
  high: ThinkingLevel.HIGH,
};

/** Why a reply stopped: the prompt was blocked, or how the answer ended. */
const stopReason = (response: GenerateContentResponse): string =>
  response.promptFeedback?.blockReason ?? response.candidates?.[0]?.finishReason ?? 'no reason given';

/** Stop reasons that mean Google's filters declined the prompt or the answer. */
const DECLINED = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION', 'MODEL_ARMOR', 'JAILBREAK']);

export const startGeminiSession = ({ apiKey, model, thinkingLevel, systemInstruction, useVertexAI }: AiSessionOptions): AiSession => {
  const ai = new GoogleGenAI({ apiKey, vertexai: useVertexAI });
  // The chat keeps the history, so each message sees the turn so far.
  const chat = ai.chats.create({
    model,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: GEMINI_THINKING[thinkingLevel ?? DEFAULT_THINKING_LEVEL] },
    },
  });
  return {
    async send(message) {
      let response = await chat.sendMessage({ message });
      // Google warns that Gemini 4 can take commands it is asked to type for a tool call, and
      // stop without a word. The chat forgets such an exchange, so ask once more.
      if (!response.text && stopReason(response) === FinishReason.MALFORMED_FUNCTION_CALL) {
        response = await chat.sendMessage({ message });
      }
      if (response.text) return { text: response.text };
      const reason = stopReason(response);
      if (DECLINED.has(reason)) return { text: '', refusal: { category: reason.toLowerCase().replace(/_/g, ' ') } };
      throw new Error(reason === FinishReason.MAX_TOKENS ? outOfTokens : `The model gave no orders (${reason}).`);
    },
    // 503 is an overloaded model: like a rate limit, it passes.
    isRateLimit: (error: any) => error?.message?.includes('429') || error?.status === 429 || error?.status === 503 || JSON.stringify(error).includes('429'),
    explain: error => {
      if (!(error instanceof Error)) return undefined;
      // The SDK's message is the whole reply as JSON; what went wrong is the message inside.
      try {
        return shortReason(JSON.parse(error.message).error.message);
      } catch {
        return shortReason(error.message);
      }
    },
  };
};
