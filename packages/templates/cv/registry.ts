import type { CVTemplateDefinition } from "../index";
import { example as exampleOne } from "./1/example";
import { meta as metaOne } from "./1/meta";
import { schema as schemaOne } from "./1/schema";
import { TemplateOne } from "./1/template";
import { example as exampleTwo } from "./2/example";
import { meta as metaTwo } from "./2/meta";
import { schema as schemaTwo } from "./2/schema";
import { TemplateTwo } from "./2/template";

export const cvRegistry: Record<string, CVTemplateDefinition> = {
  "1": {
    id: "1",
    schema: schemaOne,
    example: exampleOne,
    meta: metaOne,
    Component: TemplateOne,
  },
  "2": {
    id: "2",
    schema: schemaTwo,
    example: exampleTwo,
    meta: metaTwo,
    Component: TemplateTwo,
  },
};
