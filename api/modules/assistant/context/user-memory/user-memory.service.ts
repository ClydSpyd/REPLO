import { ConversationService } from "../../../conversation/conversation.service";
import { AssistantService } from "../../assistant.service";
import { CONTEXT_CONFIG } from "../context.config";
import { calculateEligibleBatch } from "../eligible-batch-calculator";
import { UserMemoryRepository } from "./user-memory.repository";
import { UserMemoryType } from "./user-memory.schema";

export class UserMemoryService {
  constructor(
    private conversationService: ConversationService,
    private assistantService: AssistantService,
  ) {}

  private repository = new UserMemoryRepository();

  async maybeExtractMemoryData(userId: string, conversationId: string) {
    try {
      // retrieve existing summary
      const conversation = await this.conversationService.getContextMetadata(
        userId,
        conversationId,
      );
      if (!conversation) {
        return;
      }

      // determine messages eligible for memory extraction
      const totalMessages = conversation.total;
      const extractedMessageCount = conversation.memoryExtractedCount;
      const { eligibleMessageCount, batchSize } = calculateEligibleBatch(
        totalMessages,
        extractedMessageCount,
      );

      console.log(
        `[memory extraction] eligibleMessageCount: ${eligibleMessageCount}, batchSize: ${batchSize}`,
      );

      // skip memory extraction if not enough eligible messages
      if (eligibleMessageCount < CONTEXT_CONFIG.SUMMARY_BATCH_SIZE) {
        return;
      }

      // extract messages for memory extraction by index range
      const messagesToExtract =
        await this.conversationService.getMessagesByIndexRange(
          userId,
          conversationId,
          extractedMessageCount,
          extractedMessageCount + batchSize,
        );

      if (messagesToExtract.length === 0) {
        return;
      }

      console.log(
        `[memory extraction] messages to extract: ${messagesToExtract.length}`,
      );

      const existingMemories =
        await this.repository.retreiveUserMemoryData(userId);

      const modelOperations = await this.assistantService.extractUserMemories(
        existingMemories,
        messagesToExtract,
      );

      console.log(`[memory extraction] model operations:`, modelOperations);

      // request extraction from model
    } catch (error) {
      console.error(
        "[memory extraction] failed to extract memory data:",
        error,
      );
    }
  }
}
