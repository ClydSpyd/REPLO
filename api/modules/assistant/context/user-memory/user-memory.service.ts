import { ConversationService } from "../../../conversation/conversation.service";
import { AssistantService } from "../../assistant.service";
import { CONTEXT_CONFIG } from "../context.config";
import { ContextBatchService } from "../eligible-batch-calculator";
import { UserMemoryRepository } from "./user-memory.repository";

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
      const contextBatchService = new ContextBatchService(
        this.conversationService,
      );
      
      const messagesToExtract = await contextBatchService.getEligibleBatch(
        userId,
        conversationId,
        conversation.total,
        conversation.memoryExtractedCount,
        CONTEXT_CONFIG.SUMMARY_BATCH_SIZE,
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
