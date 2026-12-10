export const MEMORY_CATEGORIES = ["Durable", "Evolving", "Historical"] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export type UserMemoryType = {
  memoryId: string;
  category: MemoryCategory;
  content: string;
};
