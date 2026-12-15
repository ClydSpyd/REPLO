import { beforeEach, describe, expect, it, vi } from "vitest";
import { UserMemoryService } from "../user-memory/user-memory.service";
import { UserMemoryRepository } from "../user-memory/user-memory.repository";
import { ConversationService } from "../../../conversation/conversation.service";
import { AssistantService } from "../../../assistant/assistant.service";
import { ContextBatchService } from "../../context/context-batch.service";
import { ConversationMessage } from "../../../conversation/conversation.types";
import { MemoryOperation } from "./user-memory.schema";
import { UserMemoryType } from "./user-memory.types";
import { validateMemoryOperations } from "./validate-memory-operations";
import mongoose from "mongoose";
import { CONTEXT_CONFIG } from "../context.config";

const USER_ID = "user-id";
const CONVERSATION_ID = "conversation-id";

const messages: ConversationMessage[] = [
  {
    role: "user",
    content: "HELLO",
  },
];

const memories: UserMemoryType[] = [
  { memoryId: "1", category: "Evolving", content: "Trying to get lean" },
];

const modelOps: MemoryOperation[] = [
  {
    operation: "UPDATE",
    category: "Evolving",
    content: "DO THE THING",
    memoryId: "1",
  },
];

vi.mock("../../../conversation/conversation.service");
vi.mock("../../../assistant/assistant.service");
vi.mock("../../context/context-batch.service");
vi.mock("../user-memory/user-memory.repository");
vi.mock("./validate-memory-operations");
vi.spyOn(mongoose, "startSession")

describe("UserMemoryService", () => {
  let userMemoryService: UserMemoryService;
  let conversationService: ConversationService;
  let assistantService: AssistantService;
  let contextBatchService: ContextBatchService;
  let userMemoryRepository: UserMemoryRepository;
  let session;

  beforeEach(async () => {
    vi.resetAllMocks();
    conversationService = new ConversationService();
    assistantService = new AssistantService();
    contextBatchService = new ContextBatchService(conversationService);
    userMemoryRepository = new UserMemoryRepository();

    userMemoryService = new UserMemoryService(
      conversationService,
      assistantService,
      contextBatchService,
      userMemoryRepository,
    );

    // arrange
    vi.mocked(contextBatchService.getEligibleBatch).mockResolvedValue(messages);
    vi.mocked(assistantService.extractUserMemories).mockResolvedValue(modelOps);
    vi.mocked(validateMemoryOperations).mockReturnValue(true);
    vi.mocked(conversationService.getContextMetadata).mockResolvedValue({
      total: 100,
      summary: "hello world",
      summarisedMessageCount: 10,
      memoryExtractedCount: 10,
    });
    session = vi.mocked(mongoose.startSession).mockResolvedValue({
      withTransaction: async (fn: () => Promise<void>) => fn(),
      endSession: vi.fn(),
    } as any);
  });

  it("requests a batch using the conversation's total and checkpoint", async () => {
    // arrange
    vi.mocked(conversationService.getContextMetadata).mockResolvedValue({
      total: 15,
      summary: "hello world",
      summarisedMessageCount: 10,
      memoryExtractedCount: 10,
    });

    // act
    await userMemoryService.maybeExtractMemoryData(USER_ID, CONVERSATION_ID);

    // assert
    expect(contextBatchService.getEligibleBatch).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      15,
      10,
      CONTEXT_CONFIG.MAXIMUM_BATCH_SIZE
    );
  });

  it("skips memory retrieval without eligible batch", async () => {
    // arrange
    vi.mocked(contextBatchService.getEligibleBatch).mockResolvedValue([]);

    // act
    await userMemoryService.maybeExtractMemoryData(USER_ID, CONVERSATION_ID);

    // assert
    expect(userMemoryRepository.retreiveUserMemoryData).not.toHaveBeenCalled();
  });

  it("retrieves existing and extracts new memories when eligible batch is returned", async () => {
    // arrange
    // [[beforeEach getContextMetadata]]
    // [[beforeEach getEligibleBatch]]
    vi.mocked(userMemoryRepository.retreiveUserMemoryData).mockResolvedValue(
      memories,
    );

    // act
    await userMemoryService.maybeExtractMemoryData(USER_ID, CONVERSATION_ID);

    // assert
    expect(userMemoryRepository.retreiveUserMemoryData).toHaveBeenCalledWith(
      USER_ID,
    );
    expect(assistantService.extractUserMemories).toHaveBeenCalledWith(
      memories,
      messages,
    );
  });

  it("validates memory operations before applying them", async () => {
    // arrange
    // [[beforeEach getEligibleBatch]]
    // [[beforeEach extractUserMemories]]
    vi.mocked(userMemoryRepository.retreiveUserMemoryData).mockResolvedValue(
      memories,
    );
    
    // act
    await userMemoryService.maybeExtractMemoryData(USER_ID, CONVERSATION_ID);
    
    // assert
    expect(validateMemoryOperations).toHaveBeenCalledWith(memories, modelOps);
  });
  
  it("applies validated memory operations", async () => {
    // arrange
    // [[beforeEach getEligibleBatch]]
    // [[beforeEach extractUserMemories]]
    vi.mocked(userMemoryRepository.retreiveUserMemoryData).mockResolvedValue(
      memories,
    );

    // act
    await userMemoryService.maybeExtractMemoryData(USER_ID, CONVERSATION_ID);

    // assert
    expect(userMemoryRepository.applyOperations).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      modelOps,
      expect.anything(),
    );
    expect(conversationService.updateMemoryExtractedCount).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      11,
      expect.anything(),
    );
  });
});
