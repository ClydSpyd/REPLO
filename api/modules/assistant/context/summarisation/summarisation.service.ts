import { ConversationService } from "../../../conversation/conversation.service";
import { AssistantService } from "../../assistant.service";
import { ContextBatchService } from "../eligible-batch-calculator";
import { CONTEXT_CONFIG } from "../context.config";
import { mapConversationMessages } from "../conversation-message-mapper";

export class SummarisationService {
  constructor(
    private conversationService: ConversationService,
    private assistantService: AssistantService,
  ) {}

  async maybeSummarise(userId: string, conversationId: string) {
    try {
      // retrieve existing meta context
      const metaContext = await this.conversationService.getContextMetadata(
        userId,
        conversationId,
      );
      if (!metaContext) {
        return;
      }

      const contextBatchService = new ContextBatchService(
        this.conversationService,
      );

      const messagesToSummarise = await contextBatchService.getEligibleBatch(
        userId,
        conversationId,
        metaContext.total,
        metaContext.summarisedMessageCount,
        CONTEXT_CONFIG.SUMMARY_BATCH_SIZE,
      );

      // skip summarisation if not enough eligible messages
      if (messagesToSummarise.length === 0) {
        return;
      }

      console.log(
        `[summarisation] messages to summarise: ${messagesToSummarise.length}`,
      );

      // generate updated summary using assistant service
      const updatedSummary = await this.assistantService.summariseConversation(
        metaContext.summary,
        mapConversationMessages(messagesToSummarise),
      );

      if (!updatedSummary.trim()) {
        throw new Error("LLM returned an empty summary");
      }

      // update conversation summary in DB, increment summarisedMessageCount
      await this.conversationService.updateSummary(
        userId,
        conversationId,
        updatedSummary,
        metaContext.summarisedMessageCount + messagesToSummarise.length,
      );

      console.log("[summarisation] Completed", {
        conversationId,
        messagesSummarised: messagesToSummarise.length,
        previousCheckpoint: metaContext.summarisedMessageCount,
        newCheckpoint:
          metaContext.summarisedMessageCount + messagesToSummarise.length,
      });
      
    } catch (error) {
      console.error("[summarisation] failed to summarise metaContext:", error);
    }
  }
}
