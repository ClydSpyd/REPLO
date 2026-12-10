import { beforeEach, describe, expect, it, vi } from "vitest";
import { SummarisationService } from "./summarisation.service";
import { ConversationService } from "../../../conversation/conversation.service";
import { ContextBatchService } from "../eligible-batch-calculator";
import { AssistantService } from "../../assistant.service";
import { CONTEXT_CONFIG } from "../context.config";
import { ConversationMessage } from "../../../conversation/conversation.types";

vi.mock("../../../conversation/conversation.service");
vi.mock("../../assistant.service");
vi.mock("../eligible-batch-calculator");

const USER_ID = "user-123";
const CONVERSATION_ID = "conversation-123";
const PREVIOUS_SUMMARY = "User is bulking";
const UPDATED_SUMMARY = "Planning a bulk programme";
const MOCK_MESSAGES: ConversationMessage[] = [
  {
    content: "User wants to bulk",
    role: "user",
  },
];

describe("SummarisationService", () => {
  let summarisationService: SummarisationService;
  let conversationService: ConversationService;
  let assistantService: AssistantService;
  let contextBatchService: ContextBatchService;

  beforeEach(() => {
    vi.resetAllMocks();

    conversationService = new ConversationService();
    assistantService = new AssistantService();
    contextBatchService = new ContextBatchService(conversationService);
    summarisationService = new SummarisationService(
      conversationService,
      assistantService,
      contextBatchService,
    );

    vi.mocked(assistantService.summariseConversation).mockResolvedValue(
      UPDATED_SUMMARY,
    );

    vi.mocked(conversationService.getMessagesByIndexRange).mockResolvedValue(
      MOCK_MESSAGES,
    );

    vi.mocked(conversationService.getContextMetadata).mockResolvedValue({
      total: 25,
      summary: PREVIOUS_SUMMARY,
      summarisedMessageCount: 5,
      memoryExtractedCount: 5,
    });

    vi.mocked(contextBatchService.getEligibleBatch).mockResolvedValue(
      MOCK_MESSAGES,
    );
  });

  it("Retrieves conversation metadata", async () => {
    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(conversationService.getContextMetadata).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
    );
  });

  it("does not summarise when no eligible batch", async () => {
    vi.mocked(contextBatchService.getEligibleBatch).mockResolvedValue([]);

    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(assistantService.summariseConversation).not.toHaveBeenCalled();
  });

  it("summarises at minimum threshold", async () => {
    // beforeEach -> getContextMetadata()
    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(assistantService.summariseConversation).toHaveBeenCalled();
  });

  it("passes maximum batch size to the batch calculator", async () => {
    vi.mocked(conversationService.getContextMetadata).mockResolvedValue({
      total: 100,
      summary: PREVIOUS_SUMMARY,
      summarisedMessageCount: 5,
      memoryExtractedCount: 5,
    });

    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(contextBatchService.getEligibleBatch).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      100,
      5,
      CONTEXT_CONFIG.MAXIMUM_BATCH_SIZE,
    );
  });

  it("does not call model when no messages returned", async () => {
    vi.mocked(contextBatchService.getEligibleBatch).mockResolvedValue([]);
    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(contextBatchService.getEligibleBatch).toHaveBeenCalled();
    expect(assistantService.summariseConversation).not.toHaveBeenCalled();
    expect(conversationService.updateSummary).not.toHaveBeenCalled();
  });

  it("passes LLM the correct context", async () => {
    // beforeEach -> getContextMetadata()
    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(assistantService.summariseConversation).toHaveBeenCalledWith(
      PREVIOUS_SUMMARY,
      MOCK_MESSAGES,
    );
    expect(conversationService.updateSummary).toHaveBeenCalledWith(
      USER_ID,
      CONVERSATION_ID,
      UPDATED_SUMMARY,
      6, // initial count (5) plus length of summarised msgs (MOCK_MESSAGES in this case)
    );
  });

  it("does not update DB for empty summary", async () => {
    // beforeEach -> getContextMetadata()
    vi.mocked(assistantService.summariseConversation).mockResolvedValue("");
    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(conversationService.updateSummary).not.toHaveBeenCalled();
  });

  it("Database is not updated when LLM request fails", async () => {
    vi.mocked(assistantService.summariseConversation).mockRejectedValue(
      new Error("LLM request failed"),
    );

    await summarisationService.maybeSummarise(USER_ID, CONVERSATION_ID);
    expect(assistantService.summariseConversation).toHaveBeenCalled();
    expect(conversationService.updateSummary).not.toHaveBeenCalled();
  });
});
