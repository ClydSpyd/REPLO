import { CONTEXT_CONFIG } from "./context.config";

export const calculateEligibleBatch = (
  totalMessages: number,
  currentCheckoint: number,
): {
  eligibleMessageCount: number;
  batchSize: number;
} => {
  const eligibleMessageCount =
    totalMessages - currentCheckoint - CONTEXT_CONFIG.RECENT_WINDOW_SIZE;

  const batchSize = Math.min(
    eligibleMessageCount,
    CONTEXT_CONFIG.MAXIMUM_BATCH_SIZE,
  );

  return {
    eligibleMessageCount,
    batchSize,
  };
};
