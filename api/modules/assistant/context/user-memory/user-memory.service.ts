import { ConversationService } from "../../../conversation/conversation.service";
import { AssistantService } from "../../assistant.service";
import { CONTEXT_CONFIG } from "../context.config";
import { ContextBatchService } from "../eligible-batch-calculator";
import { UserMemoryRepository } from "./user-memory.repository";
import { validateMemoryOperations } from "./validate-memory-operations";
import type { UserMemoryType } from "./user-memory.types";
import mongoose from "mongoose";

export class UserMemoryService {
  constructor(
    private conversationService: ConversationService,
    private assistantService: AssistantService,
    private contextBatchService: ContextBatchService,
  ) {}

  private repository = new UserMemoryRepository();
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

      const existingMemories =
        (await this.repository.retreiveUserMemoryData(userId)) ?? [];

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

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await this.repository.applyOperations(
            userId,
            conversationId,
            modelOperations,
            session,
          );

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
