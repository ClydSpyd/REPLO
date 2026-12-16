import mongoose from "mongoose";
import { UserMemoryData } from "./user-memory.model";
import { UserMemoryType, MemoryCategory } from "./user-memory.types";
import { MemoryOperation } from "./user-memory.schema";

export class UserMemoryRepository {
  async retreiveUserMemoryData(userId: string): Promise<UserMemoryType[]> {
    const doc = await UserMemoryData.findOne({ userId }).lean();
    if (!doc) return [];

    return doc.entries.map((entry) => ({
      memoryId: entry._id!.toString(),
      category: entry.category,
      content: entry.content,
    }));
  }

  async addNewUserMemory(
    userId: string,
    memory: { category: MemoryCategory; content: string },
  ): Promise<void> {
    const doc = await UserMemoryData.findOne({ userId });
    if (!doc) {
      await UserMemoryData.create({
        userId,
        entries: [{ category: memory.category, content: memory.content }],
      });
      return;
    }

    doc.entries.push({ category: memory.category, content: memory.content });
    await doc.save();
  }

  async updateUserMemory(
    userId: string,
    memoryId: string,
    memory: { category: MemoryCategory; content: string },
  ): Promise<void> {
    const doc = await UserMemoryData.findOne({ userId });
    if (!doc) return;

    const entry = doc.entries.id(memoryId);
    if (!entry) return;

    entry.category = memory.category;
    entry.content = memory.content;
    await doc.save();
  }

  async deleteUserMemory(userId: string, memoryId: string): Promise<void> {
    const doc = await UserMemoryData.findOne({ userId });
    if (!doc) return;

    doc.entries.pull({ _id: memoryId });
    await doc.save();
  }

  async applyOperations(
    userId: string,
    conversationId: string,
    ops: MemoryOperation[],
    session: mongoose.ClientSession,
  ) {
    const doc =
      (await UserMemoryData.findOne({ userId }).session(session)) ??
      new UserMemoryData({ userId, entries: [] });

    for (const op of ops) {
      switch (op.operation) {
        case "ADD":
          doc.entries.push({
            category: op.category,
            content: op.content,
            sourceConversationId: conversationId,
          });
          break;
        case "UPDATE":
          doc.entries
            .id(op.memoryId)
            ?.set({ category: op.category, content: op.content });
          break;
        case "REMOVE":
          doc.entries.pull({ _id: op.memoryId });
          break;
      }
    }

    await doc.save({ session });
  }
}
