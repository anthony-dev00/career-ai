import type {
  EasyInputMessage,
  ResponseInputItem,
  ResponseInputText,
  ResponseOutputMessage,
} from "openai/resources/responses/responses";

export type InputMessageRole = "user" | "assistant" | "system" | "developer";

function buildInputText(text: string): ResponseInputText {
  return {
    type: "input_text",
    text,
  };
}

let assistantMessageCounter = 0;

function buildAssistantMessage(text: string): ResponseOutputMessage {
  assistantMessageCounter += 1;
  return {
    id: `msg_assistant_history_${assistantMessageCounter}`,
    role: "assistant",
    type: "message",
    status: "completed",
    content: [
      {
        type: "output_text",
        text,
        annotations: [],
      },
    ],
  };
}

export function toInputMessage(
  role: InputMessageRole,
  text: string,
): ResponseInputItem {
  if (role === "assistant") {
    return buildAssistantMessage(text);
  }

  const message: EasyInputMessage = {
    role,
    type: "message" as const,
    content: [buildInputText(text)],
  };

  return message;
}

export function toInputMessages(
  messages: Array<{ role: InputMessageRole; content: string }>,
): ResponseInputItem[] {
  return messages.map((message) =>
    toInputMessage(message.role, message.content),
  );
}
