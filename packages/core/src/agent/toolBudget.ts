/**
 * Roadmap 6.1: a run may make this many tool calls before the loop must answer with what it has.
 * Raised from 8 to 10: on a real mailbox the sender-history searches and thread reads before the
 * quote lookup used up 8 calls, so the run ended with "rate being confirmed" instead of a quote.
 */
export const DEFAULT_TOOL_CALL_LIMIT = 10;

export class ToolBudgetExceededError extends Error {
  constructor(readonly limit: number) {
    super(`tool call limit of ${limit} reached`);
    this.name = 'ToolBudgetExceededError';
  }
}

export interface ToolBudget {
  /** Records one call of `toolName`; throws ToolBudgetExceededError when the limit is already spent. */
  consume(toolName: string): void;
  readonly used: number;
  readonly limit: number;
  readonly calls: readonly string[];
}

/** One budget per agent run; the tools consume it, the loop reads it for the run record. */
export function createToolBudget(limit = DEFAULT_TOOL_CALL_LIMIT): ToolBudget {
  const calls: string[] = [];
  return {
    consume(toolName) {
      if (calls.length >= limit) throw new ToolBudgetExceededError(limit);
      calls.push(toolName);
    },
    get used() {
      return calls.length;
    },
    limit,
    calls,
  };
}
