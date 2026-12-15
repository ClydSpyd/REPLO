import { ConversationService } from "../../../conversation/conversation.service";
import { AssistantService } from "../../assistant.service";
import { CONTEXT_CONFIG } from "../context.config";
import { ContextBatchService } from "../context-batch.service";
import { UserMemoryRepository } from "./user-memory.repository";
import { validateMemoryOperations } from "./validate-memory-operations";
import mongoose from "mongoose";

export class UserMemoryService {
  constructor(
    private conversationService: ConversationService,
    private assistantService: AssistantService,
    private contextBatchService: ContextBatchService,
    private userMemoryRepository: UserMemoryRepository,
  ) {}

  private inFlight = new Set<string>();

  async maybeExtractMemoryData(userId: string, conversationId: string) {
    const key = userId;
    if (this.inFlight.has(key)) return; // another run owns this batch
    this.inFlight.add(key);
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
      console.log(`[ø]`, messagesToExtract);

      const existingMemories =
        await this.userMemoryRepository.retreiveUserMemoryData(userId);

      console.log(`[memory extraction]`, {
        messagesToExtract: messagesToExtract.length,
        existingMemories,
      });

      // request extraction from model
      const modelOperations = await this.assistantService.extractUserMemories(
        existingMemories,
        messagesToExtract,
      );

      console.log(`[memory extraction] model operations:`, {
        modelOperations,
        existingMemories,
      });

      if (!validateMemoryOperations(existingMemories, modelOperations)) {
        console.log(`[memory extraction] one or more model operations invalid`);
        return;
      }

      console.log(`[øø] applying model operations`, modelOperations);

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          if (modelOperations.length > 0) {
            await this.userMemoryRepository.applyOperations(
              userId,
              conversationId,
              modelOperations,
              session,
            );
          }

          await this.conversationService.updateMemoryExtractedCount(
            userId,
            conversationId,
            conversation.memoryExtractedCount + messagesToExtract.length,
            session,
          );
        });
      } finally {
        await session.endSession();
      }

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
    } finally {
      this.inFlight.delete(key);
    }
  }
}
