// One Claude call per agent, with a strict output schema: an agent physically cannot
// return anything other than its own object type.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const client = new Anthropic();

export async function runAgent<T extends z.ZodType>(opts: { system: string; input: string; schema: T; maxTokens?: number }): Promise<z.infer<T>> {
  const res = await client.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 4000,
    output_config: { effort: "low", format: zodOutputFormat(opts.schema) },
    system: opts.system,
    messages: [{ role: "user", content: opts.input }],
  });
  if (res.stop_reason === "refusal") throw new Error("Model declined this request");
  if (!res.parsed_output) throw new Error("Agent returned no structured output");
  return res.parsed_output as z.infer<T>;
}
