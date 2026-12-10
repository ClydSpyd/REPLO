import { beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantOrchestrator } from "./assistant.orchestrator";
import { ConversationService } from "../conversation/conversation.service";
import { AssistantService } from "./assistant.service";
import { RoutineProposal } from "./tools";
import { SummarisationService } from "./context/summarisation/summarisation.service";
import { UserMemoryService } from "./context/user-memory/user-memory.service";
import { ContextBatchService } from "./context/eligible-batch-calculator";
import { UserMemoryRepository } from "./context/user-memory/user-memory.repository";

vi.mock("../conversation/conversation.service");
vi.mock("./assistant.service");
vi.mock("./context/summarisation/summarisation.service");
vi.mock("./context/user-memory/user-memory.service");
vi.mock("./context/eligible-batch-calculator");
vi.mock("./context/user-memory/user-memory.repository") ;

describe("AssistantOrchestrator", () => {
  let conversationService!: ConversationService;
  let assistantService!: AssistantService;
  let summarisationService!: SummarisationService;
  let orchestrator!: AssistantOrchestrator;
  let userMemoryService!: UserMemoryService;
  let contextBatchService!: ContextBatchService;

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
    userMemoryService = new UserMemoryService(
      conversationService,
      assistantService,
      contextBatchService,
    );

    orchestrator = new AssistantOrchestrator(
      conversationService,
      assistantService,
      summarisationService,
      userMemoryService,
    );

    vi.mocked(assistantService.streamChat).mockResolvedValue(undefined);

    vi.mocked(conversationService.appendAssistantMessage).mockResolvedValue(
      undefined,
    );

    vi.mocked(conversationService.appendUserMessage).mockResolvedValue(
      "conversation-123",
    );

    vi.mocked(conversationService.getContextMetadata).mockResolvedValue({
      total: 5,
      summary: "The user prefers strength training.",
      summarisedMessageCount: 2,
      memoryExtractedCount: 2,
    });

    vi.mocked(conversationService.appendProposal).mockResolvedValueOnce(
      "proposal-123",
    );

    vi.mocked(conversationService.getMessagesByIndexRange).mockResolvedValue([
      {
        role: "user",
        content: "Build me a workout routine",
      },
    ]);

    vi.mocked(
      UserMemoryRepository.prototype.retreiveUserMemoryData,
    ).mockResolvedValue([]);
  });

  it("persists the user message before retrieving context", async () => {
    await orchestrator.handleIncomingMessage(
      "Build me a workout routine",
      "user-123",
      {
        onToken: vi.fn(),
        onProposal: vi.fn(),
      },
    );
    expect(conversationService.appendUserMessage).toHaveBeenCalledWith(
      "user-123",
      "Build me a workout routine",
    );

    const appendOrder = vi.mocked(conversationService.appendUserMessage).mock
      .invocationCallOrder[0];

    const retrievalOrder = vi.mocked(
      conversationService.getMessagesByIndexRange,
    ).mock.invocationCallOrder[0];

    expect(appendOrder).toBeLessThan(retrievalOrder);
  });

  it("retrieves context for the correct conversation", async () => {
    await orchestrator.handleIncomingMessage(
      "Build me a workout routine",
      "user-123",
      {
        onToken: vi.fn(),
        onProposal: vi.fn(),
      },
    );

    expect(conversationService.getMessagesByIndexRange).toHaveBeenCalledWith(
      "user-123",
      "conversation-123",
      2,
      5,
    );

    expect(conversationService.getContextMetadata).toHaveBeenCalledWith(
      "user-123",
      "conversation-123",
    );
  });

  it("passes the assembled model context to AssistantService", async () => {
    await orchestrator.handleIncomingMessage(
      "Build me a workout routine",
      "user-123",
      {
        onToken: vi.fn(),
        onProposal: vi.fn(),
      },
    );
    const [modelContext] = vi.mocked(assistantService.streamChat).mock.calls[0];

    expect(modelContext.system).toContain("CORE INSTRUCTIONS:");
    expect(modelContext.system).toContain("You are Coach");
    expect(modelContext.system).toContain(
      "The user prefers strength training.",
    );

    expect(modelContext.messages).toEqual([
      {
        role: "user",
        content: "Build me a workout routine",
      },
    ]);
  });

  it("forwards streamed tokens to the caller", async () => {
    const onToken = vi.fn();

    // The mocked model streams one token through the callback it is given.
    vi.mocked(assistantService.streamChat).mockImplementationOnce(
      async (_context, emitToken) => {
        emitToken("Hello");
      },
    );

    await orchestrator.handleIncomingMessage(
      "Build me a workout routine",
      "user-123",
      {
        onToken,
        onProposal: vi.fn(),
      },
    );

    expect(onToken).toHaveBeenCalledWith("Hello");
  });

  it("persists the accumulated assistant response", async () => {
    vi.mocked(assistantService.streamChat).mockImplementationOnce(
      async (_context, emitToken) => {
        emitToken("Hello");
        emitToken("World");
      },
    );

    await orchestrator.handleIncomingMessage(
      "Build me a workout routine",
      "user-123",
      {
        onToken: vi.fn(),
        onProposal: vi.fn(),
      },
    );

    expect(conversationService.appendAssistantMessage).toHaveBeenCalledWith(
      "user-123",
      "conversation-123",
      "HelloWorld",
    );

    expect(conversationService.appendAssistantMessage).toHaveBeenCalledTimes(1);
  });

  it("persists routine proposals before emitting them", async () => {
    const onProposal = vi.fn();

    vi.mocked(assistantService.streamChat).mockImplementationOnce(
      async (_context, _emitToken, emitProposal) => {
        await emitProposal({} as RoutineProposal);
      },
    );

    await orchestrator.handleIncomingMessage(
      "Build me a workout routine",
      "user-123",
      {
        onToken: vi.fn(),
        onProposal,
      },
    );

    const persistOrder = vi.mocked(conversationService.appendProposal).mock
      .invocationCallOrder[0];

    const emitOrder = vi.mocked(onProposal).mock.invocationCallOrder[0];

    expect(persistOrder).toBeLessThan(emitOrder);

    expect(conversationService.appendProposal).toHaveBeenCalledWith(
      "user-123",
      "conversation-123",
      {},
    );

    expect(onProposal).toHaveBeenCalledWith({
      proposalId: "proposal-123",
    });
  });

  it("propagates model execution failures", async () => {
    vi.mocked(assistantService.streamChat).mockRejectedValueOnce(
      new Error("Model execution failed"),
    );

    await expect(
      orchestrator.handleIncomingMessage(
        "Build me a workout routine",
        "user-123",
        {
          onToken: vi.fn(),
          onProposal: vi.fn(),
        },
      ),
    ).rejects.toThrow("Model execution failed");

    expect(conversationService.appendAssistantMessage).not.toHaveBeenCalled();
  });

  it("does not invoke the model if user persistence fails", async () => {
    vi.mocked(conversationService.appendUserMessage).mockRejectedValueOnce(
      new Error("Database unavailable"),
    );

    await expect(
      orchestrator.handleIncomingMessage(
        "Build me a workout routine",
        "user-123",
        {
          onToken: vi.fn(),
          onProposal: vi.fn(),
        },
      ),
    ).rejects.toThrow("Database unavailable");

    expect(conversationService.getMessagesByIndexRange).not.toHaveBeenCalled();
    expect(conversationService.getContextMetadata).not.toHaveBeenCalled();
    expect(assistantService.streamChat).not.toHaveBeenCalled();
    expect(conversationService.appendAssistantMessage).not.toHaveBeenCalled();
  });

  it("summarises after saving the message and before retrieving context", async () => {
    await orchestrator.handleIncomingMessage(
      "Build me a workout routine",
      "user-123",
      { onToken: vi.fn(), onProposal: vi.fn() },
    );

    const appendOrder = vi.mocked(conversationService.appendUserMessage).mock
      .invocationCallOrder[0];

    const summarisationOrder = vi.mocked(summarisationService.maybeSummarise)
      .mock.invocationCallOrder[0];

    const retrievalOrder = vi.mocked(conversationService.getContextMetadata)
      .mock.invocationCallOrder[0];

    expect(appendOrder).toBeLessThan(summarisationOrder);
    expect(summarisationOrder).toBeLessThan(retrievalOrder);
  });
});
