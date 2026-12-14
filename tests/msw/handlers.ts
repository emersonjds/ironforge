import { athleteHandlers } from "./athlete-handlers";
import { authHandlers } from "./auth-handlers";
import { loadHistoryHandlers } from "./load-history-handlers";
import { sessionHandlers } from "./session-handlers";

export const handlers = [
  ...authHandlers,
  ...sessionHandlers,
  ...loadHistoryHandlers,
  ...athleteHandlers,
];
