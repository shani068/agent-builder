import { tool } from "@langchain/core/tools";
import { z } from "zod";

// Parse only arithmetic. Model input is never evaluated as JavaScript.
function calculate(expression: string) {
  const tokens = expression.match(/\d+(?:\.\d*)?|\.\d+|\*\*|[^\s]/g) ?? [];
  let index = 0;

  function factor(): number {
    const token = tokens[index++];
    if (token === "-") return -factor();
    if (token === "+") return factor();
    let value: number;
    if (token === "(") {
      value = sum();
      if (tokens[index++] !== ")") throw new Error("Missing parenthesis");
    } else {
      value = Number(token);
    }
    if (tokens[index] === "**") {
      index++;
      value **= factor();
    }
    return value;
  }

  function product() {
    let value = factor();
    while (tokens[index] === "*" || tokens[index] === "/") {
      value = tokens[index++] === "*" ? value * factor() : value / factor();
    }
    return value;
  }

  function sum() {
    let value = product();
    while (tokens[index] === "+" || tokens[index] === "-") {
      value = tokens[index++] === "+" ? value + product() : value - product();
    }
    return value;
  }

  const result = sum();
  if (index !== tokens.length || !Number.isFinite(result)) throw new Error("Invalid calculation");
  return result;
}

export const calculatorTool = tool(
  async ({ expression }) => {
    try {
      return String(calculate(expression));
    } catch {
      return "Invalid math expression";
    }
  },
  {
    name: "calculator",
    description: "Do math calculations. Example: 12 * 8",
    schema: z.object({ expression: z.string().max(512) }),
  }
);
