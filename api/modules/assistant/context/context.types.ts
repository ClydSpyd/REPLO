/** One turn in the conversation. Mirrors the Anthropic message shape. */
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ContextBuilderInput {
  systemInstructions: string[];
  userMemory: string[];
  summary?: string;
  recentMessages: ChatMessage[];
}

export interface ChatModelContext {
  system: string;
  messages: ChatMessage[];
}
