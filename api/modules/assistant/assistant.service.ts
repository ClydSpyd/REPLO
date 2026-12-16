import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  MemoryResponseSchema,
  MemoryOperation,
} from "./context/user-memory/user-memory.schema";
import { UserMemoryType } from "./context/user-memory/user-memory.types";

import { CONTEXT_CONFIG } from "./context/context.config";
import {
  searchExercisesTool,
  createAnalyzeTrainingPeriodTool,
  createListSessionsTool,
  createProposeRoutineTool,
  RoutineProposal,
  createReadRoutinesTool,
} from "./tools";
import { ChatMessage, ChatModelContext } from "./context/context.types";
import { buildSummarisationPrompt } from "./prompts/summarisation.prompt";
import { buildUserMemoryPrompt } from "./prompts/user-memory.prompt";

const client = new Anthropic();

const buildTools = (
  userId: string,
  emitProposal: (proposal: RoutineProposal) => void | Promise<void>,
) => {
  const analyzePeriodTool = createAnalyzeTrainingPeriodTool(userId);
  const listSessionsTool = createListSessionsTool(userId);
  const proposeRoutineTool = createProposeRoutineTool(emitProposal);
  const readRoutinesTool = createReadRoutinesTool(userId);
  return [
    listSessionsTool,
    searchExercisesTool,
    analyzePeriodTool,
    proposeRoutineTool,
    readRoutinesTool,
  ];
};

function toModelMessages(messages: ChatMessage[]): ChatMessage[] {
  // Mongo entries also carry createdAt, which is rejected by the toolRunner
  return messages.map(({ role, content }) => ({ role, content }));
}

export class AssistantService {
  /**
   * Stream a reply for the given conversation. The tool-runner drives the whole
   * agentic loop (call model → run any tool → repeat); `onToken` receives each
   * text delta. Resolves when the reply is complete (rejects on API error).
   */
  async streamChat(
    modelContext: ChatModelContext,
    onToken: (text: string) => void,
    emitProposal: (proposal: RoutineProposal) => void | Promise<void>,
    userId: string,
  ): Promise<void> {
    console.log(`[assistant] streamChat: req userID ${userId}`);

    const tools = buildTools(userId, emitProposal);

    const runner = client.beta.messages.toolRunner({
      model: "claude-sonnet-5",
      max_tokens: 64000,
      thinking: { type: "adaptive" },
      system: modelContext.system,
      tools,
      messages: toModelMessages(modelContext.messages),
      stream: true,
    });

    // With stream: true the runner yields one message-stream per loop iteration.
    // Forward text deltas only — thinking and tool-input deltas stay internal.
    for await (const messageStream of runner) {
      for await (const event of messageStream) {
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta"
        ) {
          onToken(event.delta.text);
        }
      }
    }
  }

  async summariseConversation(
    previousSummary: string,
    messages: ChatMessage[],
  ): Promise<string> {
    // Construct summarisation prompt
    const prompt = buildSummarisationPrompt(previousSummary, messages);

    // Execute LLM request
    const response = await client.beta.messages.create({
      model: "claude-sonnet-5",
      max_tokens: CONTEXT_CONFIG.SUMMARY_MAX_TOKENS,
      ...prompt,
    });

    if (response.stop_reason === "max_tokens") {
      console.log({
        stopReason: response.stop_reason,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        blockTypes: response.content.map((b) => b.type),
        raw: response,
      });

      throw new Error("Summarisation response truncated");
    }

    // Return updated summary
    return response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n");
  }

  async extractUserMemories(
    existingMemories: UserMemoryType[],
    newMessages: ChatMessage[],
  ): Promise<MemoryOperation[]> {
    // Construct memory extraction prompt
    const prompt = buildUserMemoryPrompt(existingMemories, newMessages);

    // Execute LLM request
    const response = await client.messages.parse({
      model: "claude-sonnet-5",
      max_tokens: CONTEXT_CONFIG.MEMORY_MAX_TOKENS,
      ...prompt,
      output_config: {
        format: zodOutputFormat(MemoryResponseSchema),
      },
    });

    // A truncated response can't be parsed, so report it as such
    if (response.stop_reason === "max_tokens") {
      throw new Error("Memory extraction response truncated");
    }

    if (!response.parsed_output) {
      throw new Error("Memory extraction returned no parsed output");
    }

    return response.parsed_output.operations;
  }
}
