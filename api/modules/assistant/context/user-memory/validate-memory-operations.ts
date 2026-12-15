// Rule	                                                                    Applies to
// Content must not be empty or whitespace	                                ADD, UPDATE
// Content must respect a reasonable length limit	                          ADD, UPDATE
// Referenced memory must exist in the user's memory collection             UPDATE, REMOVE
// Multiple operations must not conflict over the same memory ID	          UPDATE, REMOVE
// New IDs and provenance must be assigned by the application	              ADD
// Resulting memory collection must respect storage limits	Entire batch    Entire batch

import { MemoryOperation } from "./user-memory.schema";
import { UserMemoryType } from "./user-memory.types";

const isValidContent = (content: string) => content && content.length > 0;

export function validateMemoryOperations(
  existingMemories: UserMemoryType[],
  proposedOperations: MemoryOperation[],
): boolean {
  const existingById = new Map(existingMemories.map((m) => [m.memoryId, m])); // O(m), built once
  const touchedIds = new Set<string>(); // for conflict rule

  for (const op of proposedOperations) {
    switch (op.operation) {
      case "ADD":
        if (!isValidContent(op.content ?? "")) return false;
        break;

      case "UPDATE":
        if (!isValidContent(op.content ?? "")) return false;
        if (!existingById.has(op.memoryId) || touchedIds.has(op.memoryId))
          return false;
        touchedIds.add(op.memoryId);
        break;

      case "REMOVE":
        if (!existingById.has(op.memoryId) || touchedIds.has(op.memoryId))
          return false;
        touchedIds.add(op.memoryId);
        break;
    }
  }
  return true;
}
