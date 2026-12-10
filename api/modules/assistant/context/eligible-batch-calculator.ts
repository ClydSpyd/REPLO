import { ConversationService } from "../../conversation/conversation.service";
import { CONTEXT_CONFIG } from "./context.config";
import { ConversationMessage } from "../../conversation/conversation.types";

export class ContextBatchService {
  constructor(private readonly conversationService: ConversationService) {}

  async getEligibleBatch(
    userId: string,
    conversationId: string,
    totalMessages: number,
    currentCheckpoint: number,
    maxBatchSize: number,
  ): Promise<ConversationMessage[]> {
    console.log(
      `[eligible batch] userId: ${userId}, conversationId: ${conversationId}, totalMessages: ${totalMessages}, currentCheckpoint: ${currentCheckpoint}, maxBatchSize: ${maxBatchSize}`,
    );
    const eligibleMessageCount =
      totalMessages - currentCheckpoint - CONTEXT_CONFIG.RECENT_WINDOW_SIZE;

    const batchSize = Math.min(eligibleMessageCount, maxBatchSize);

    console.log(
      `[eligible batch] total messages: ${totalMessages}, current checkpoint: ${currentCheckpoint}, eligible message count: ${eligibleMessageCount}, batch size: ${batchSize}`,
    );
    // skip summarisation if not enough eligible messages
    if (eligibleMessageCount < CONTEXT_CONFIG.SUMMARY_BATCH_SIZE) {
      return [];
    }

    // extract messages to summarise by index range
    return await this.conversationService.getMessagesByIndexRange(
      userId,
      conversationId,
      currentCheckpoint,
      currentCheckpoint + batchSize,
    );
  }
}
