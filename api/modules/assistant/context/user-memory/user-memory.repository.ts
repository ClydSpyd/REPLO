import { UserMemoryData } from "./user-memory.model";
import { UserMemoryType } from "./user-memory.schema";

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
}
