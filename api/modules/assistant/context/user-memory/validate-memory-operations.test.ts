import { describe, it, expect } from "vitest";
import { validateMemoryOperations } from "./validate-memory-operations";
import { UserMemoryType } from "./user-memory.types";

const existingMemories: UserMemoryType[] = [
  {
    memoryId: "1",
    category: "Durable",
    content: "EXISTING MEMORY",
  },
  {
    memoryId: "2",
    category: "Evolving",
    content: "ANOTHER MEMORY",
  },
];

describe("validate-memory-operations", () => {
  it("return true for valid ADD op", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "ADD",
        category: "Durable",
        content: "DO THE THING",
      },
    ]);
    expect(validationResult).toBe(true);
  });

  it("return true for valid UPDATE op", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "UPDATE",
        memoryId: "1",
        category: "Durable",
        content: "DO THE THING",
      },
    ]);
    expect(validationResult).toBe(true);
  });

  it("return true for valid REMOVE op", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "REMOVE",
        memoryId: "1",
      },
    ]);
    expect(validationResult).toBe(true);
  });

  it("returns false for non-existant UPDATE memoryId", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "UPDATE",
        memoryId: "3",
        category: "Durable",
        content: "DO THE THING",
      },
    ]);
    expect(validationResult).toBe(false);
  });

  it("returns false for non-existant REMOVE memoryId", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "REMOVE",
        memoryId: "3",
      },
    ]);
    expect(validationResult).toBe(false);
  });

  it("returns false when conflicting ops for same memory", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "UPDATE",
        memoryId: "1",
        category: "Durable",
        content: "DO THE THING",
      },
      {
        operation: "REMOVE",
        memoryId: "1",
      },
    ]);
    expect(validationResult).toBe(false);
  });

  it("returns false for multiple UPDATE ops on same memory", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "UPDATE",
        memoryId: "1",
        category: "Durable",
        content: "DO THE THING",
      },
      {
        operation: "UPDATE",
        memoryId: "1",
        category: "Durable",
        content: "DO IT AGAIN",
      },
    ]);
    expect(validationResult).toBe(false);
  });

  it("returns false for empty ADD op", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "ADD",
        category: "Durable",
        content: "",
      },
    ]);
    expect(validationResult).toBe(false);
  });

  it("returns false for empty UPDATE op", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "UPDATE",
        memoryId: "1",
        category: "Durable",
        content: "",
      },
    ]);
    expect(validationResult).toBe(false);
  });

  it("returns false for empty invalid op after valid op", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "UPDATE",
        memoryId: "1",
        category: "Durable",
        content: "DO IT",
      },
      {
        operation: "ADD",
        category: "Durable",
        content: "",
      },
    ]);
    expect(validationResult).toBe(false);
  });

  it("returns true for empty ops array", () => {
    const validationResult = validateMemoryOperations(existingMemories, []);
    expect(validationResult).toBe(true);
  });

  it("returns fals for UPDATE then REMOVE on same memory", () => {
    const validationResult = validateMemoryOperations(existingMemories, [
      {
        operation: "UPDATE",
        memoryId: "1",
        category: "Durable",
        content: "DO IT",
      },
      {
        operation: "REMOVE",
        memoryId: "1",
      },
    ]);
    expect(validationResult).toBe(false);
  });
});
