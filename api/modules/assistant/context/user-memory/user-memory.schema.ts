import { z } from "zod";

const CategorySchema = z.enum(["Durable", "Evolving", "Historical"]);

const AddMemorySchema = z.object({
  operation: z.literal("ADD"),
  category: CategorySchema,
  content: z.string(),
});

const UpdateMemorySchema = z.object({
  operation: z.literal("UPDATE"),
  memoryId: z.string(),
  category: CategorySchema,
  content: z.string(),
});

const RemoveMemorySchema = z.object({
  operation: z.literal("REMOVE"),
  memoryId: z.string(),
});

const MemorySchema = z.discriminatedUnion("operation", [
  AddMemorySchema,
  UpdateMemorySchema,
  RemoveMemorySchema,
]);

const MemoryResponseSchema = z.object({
  operations: z.array(MemorySchema),
});

export type UserMemoryType = {
  memoryId: string;
  category: "Durable" | "Evolving" | "Historical";
  content: string;
}

export {
  MemorySchema,
  MemoryResponseSchema,
  AddMemorySchema,
  UpdateMemorySchema,
  RemoveMemorySchema,
};

export type MemoryOperation = z.infer<typeof MemorySchema>;
export type MemoryResponseSchemaType = z.infer<typeof MemoryResponseSchema>;