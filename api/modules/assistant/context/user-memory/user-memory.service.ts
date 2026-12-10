import { ConversationService } from "../../../conversation/conversation.service";
import { AssistantService } from "../../assistant.service";
import { CONTEXT_CONFIG } from "../context.config";
import { ContextBatchService } from "../eligible-batch-calculator";
import { UserMemoryRepository } from "./user-memory.repository";
import { validateMemoryOperations } from "./validate-memory-operations";
import type { UserMemoryType } from "./user-memory.types";

export class UserMemoryService {
  constructor(
    private conversationService: ConversationService,
    private assistantService: AssistantService,
    private contextBatchService: ContextBatchService,
  ) {}

  private repository = new UserMemoryRepository();

  async maybeExtractMemoryData(
    userId: string,
    conversationId: string,
    existingMemories: UserMemoryType[],
  ) {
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
      const messagesToExtract = await this.contextBatchService.getEligibleBatch(
        userId,
        conversationId,
        conversation.total,
        conversation.memoryExtractedCount,
        CONTEXT_CONFIG.MAXIMUM_BATCH_SIZE,
      );

      if (messagesToExtract.length === 0) {
        return;
      }

      console.log(`[memory extraction]`, {
        messagesToExtract: messagesToExtract.length,
        existingMemories,
      });

      // request extraction from model
      const modelOperations = await this.assistantService.extractUserMemories(
        existingMemories,
        messagesToExtract,
      );

      console.log(`[memory extraction] model operations:`, modelOperations);

      if (!validateMemoryOperations(existingMemories, modelOperations)) {
        console.log(`[memory extraction] one or more model operations invalid`);
        return;
      }

      await this.repository.applyOperations(
        userId,
        conversationId,
        modelOperations,
      );

      await this.conversationService.updateMemoryExtractedCount(
        userId,
        conversationId,
        conversation.memoryExtractedCount + messagesToExtract.length,
      );

      console.log(`[memory extraction] applied model operations`, {
        conversationId,
        messagesExtracted: messagesToExtract.length,
        modelOperationsApplied: modelOperations.length,
        newCheckpoint:
          conversation.memoryExtractedCount + messagesToExtract.length,
      });
    } catch (error) {
      console.error(
        "[memory extraction] failed to extract memory data:",
        error,
      );
    }
  }
}
