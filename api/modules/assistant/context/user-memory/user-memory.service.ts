import { ConversationService } from "../../../conversation/conversation.service";
import { CONTEXT_CONFIG } from "../context.config";

export class UserMemoryService {
  constructor(private conversationService: ConversationService) {}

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
      const extractedMessageCount = conversation.memoryExtractedCount

      const eligibleMessageCount =
        totalMessages -
        extractedMessageCount -
        CONTEXT_CONFIG.RECENT_WINDOW_SIZE;

      const batchSize = Math.min(
        eligibleMessageCount,
        CONTEXT_CONFIG.MAXIMUM_BATCH_SIZE,
      );

      // skip memory extraction if not enough eligible messages
      if (eligibleMessageCount < CONTEXT_CONFIG.SUMMARY_BATCH_SIZE) {
        return;
      }

      // extract messages for memory extraction by index range
      const messagesToSummarise =
        await this.conversationService.getMessagesByIndexRange(
          userId,
          conversationId,
          extractedMessageCount,
          extractedMessageCount + batchSize,
        );

      if (messagesToSummarise.length === 0) {
        return;
      }

      console.log(
        `[memory extraction] messages to extract: ${messagesToSummarise.length}`,
      );

      // request extraction from model
    } catch (error) {}
  }
}
