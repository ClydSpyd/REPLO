import { describe, it, expect, beforeEach, vi } from "vitest";
import { ContextBatchService } from "./context-batch.service";
import { ConversationService } from "../../conversation/conversation.service";
import type { ConversationMessage } from "../../conversation/conversation.types";

const USER_ID = "user-123";
const CONVERSATION_ID = "123";
const CHECKPOINT = 40;
const MAX_BATCH_SIZE = 20;
const messages: ConversationMessage[] = [
  { role: "user", content: "How was my squat?" },
  { role: "assistant", content: "Up 5kg this month." },
];

vi.mock("../../conversation/conversation.service");

describe("ContextBatchService", () => {
  let contextBatchService: ContextBatchService;
  let conversationService: ConversationService;

  beforeEach(() => {
    vi.resetAllMocks();
    conversationService = new ConversationService();
    contextBatchService = new ContextBatchService(conversationService);

    vi.mocked(conversationService.getMessagesByIndexRange).mockResolvedValue(
      [],
    );
  });

  it("returns nothing just below the minimum threshold", async () => {
    // 59 - 40 checkpoint - 10 recent = 9 eligible
    const result = await contextBatchService.getEligibleBatch(
      USER_ID,
      CONVERSATION_ID,
      59,
      CHECKPOINT,
      MAX_BATCH_SIZE,
    );

    expect(result).toEqual([]);
    expect(conversationService.getMessagesByIndexRange).not.toHaveBeenCalled();
  });

  it("pulls eligible batch when minimum threshold is exactly met", async () => {
    // 60 - 40 checkpoint - 10 recent = 10 eligible
    await contextBatchService.getEligibleBatch(
      USER_ID,
      CONVERSATION_ID,
      60,
      CHECKPOINT,
      MAX_BATCH_SIZE,
    );

    expect(conversationService.getMessagesByIndexRange).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      CHECKPOINT,
      50,
    );
  });

  it("enforces maximum batch size", async () => {
    // 100 - 40 checkpoint - 10 recent = 50 eligible, capped at 20
    await contextBatchService.getEligibleBatch(
      USER_ID,
      CONVERSATION_ID,
      100,
      CHECKPOINT,
      MAX_BATCH_SIZE,
    );

    expect(conversationService.getMessagesByIndexRange).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      CHECKPOINT,
      60,
    );
  });

  it("excludes the protected recent window", async () => {
    // 65 - 40 checkpoint - 10 recent = 15 eligible, under the cap
    await contextBatchService.getEligibleBatch(
      USER_ID,
      CONVERSATION_ID,
      65,
      CHECKPOINT,
      MAX_BATCH_SIZE,
    );

    expect(conversationService.getMessagesByIndexRange).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      CHECKPOINT,
      55,
    );
  });
  it("returns the retrieved messages to the caller", async () => {
    vi.mocked(conversationService.getMessagesByIndexRange).mockResolvedValue(
      messages,
    );

    const result = await contextBatchService.getEligibleBatch(
      USER_ID,
      CONVERSATION_ID,
      60, // exactly the minimum, so the repository is called
      CHECKPOINT,
      MAX_BATCH_SIZE,
    );

    expect(result).toEqual(messages);
  });
});
