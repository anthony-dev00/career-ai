import { Memory } from "@mastra/memory";
import { mastraStorage } from "./storage";

export const defaultMastraMemory = new Memory({
  storage: mastraStorage,
});
