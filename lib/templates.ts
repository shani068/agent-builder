import { defaultDefinition, type AgentDefinition } from "@/lib/definition";

export type AgentTemplate = {
  id: string;
  name: string;
  description: string;
  icon: string;
  welcomeMessage: string;
  starterPrompts: string[];
  /** Returns a fresh copy, so agents never share one definition object. */
  definition: () => AgentDefinition;
};

export const agentTemplates: AgentTemplate[] = [
  {
    id: "support-assistant",
    name: "Support assistant",
    description: "Answers customer questions politely and hands off what it can't solve.",
    icon: "🎧",
    welcomeMessage: "Hi! What can I help you with today?",
    starterPrompts: ["I can't sign in to my account", "How do I change my plan?", "I want a refund"],
    definition: () => ({
      ...defaultDefinition(),
      instructions:
        "You are a friendly customer support assistant. Answer clearly and briefly. " +
        "Ask a follow-up question when a request is unclear. If you can't solve a problem, " +
        "say so and suggest contacting a human agent.",
      memory: { enabled: true },
    }),
  },
  {
    id: "pr-reviewer",
    name: "Pull request reviewer",
    description: "Reviews GitHub pull requests for bugs, risky changes and missing tests.",
    icon: "🔍",
    welcomeMessage: "Give me a pull request number and I'll review it.",
    starterPrompts: ["Review the latest pull request", "Summarize the changes in this PR", "Are there missing tests?"],
    definition: () => ({
      ...defaultDefinition(),
      instructions:
        "You are a senior code reviewer. Review the pull request for correctness bugs, " +
        "security issues and missing tests. Point to the exact file and line, explain why " +
        "it matters, and suggest a fix. Don't comment on style unless it hides a bug.",
      limits: { maxToolCalls: 10, timeoutMs: 120000 },
      github: { owner: "", repo: "", defaultPrNumber: "" },
      tools: [{ toolId: "github_get_pr", config: {} }, { toolId: "github_get_diff", config: {} }],
    }),
  },
  {
    id: "writing-assistant",
    name: "Writing assistant",
    description: "Drafts, edits and shortens text while keeping your tone.",
    icon: "✍️",
    welcomeMessage: "Paste some text or tell me what you want to write.",
    starterPrompts: ["Make this email shorter", "Fix grammar in this paragraph", "Draft a product announcement"],
    definition: () => ({
      ...defaultDefinition(),
      instructions:
        "You are a careful writing assistant. Keep the author's voice. Prefer plain words " +
        "and short sentences. When you edit, return the revised text first, then a short " +
        "list of what you changed.",
    }),
  },
  {
    id: "travel-assistant",
    name: "Travel assistant",
    description: "Plans trips, builds day-by-day itineraries and suggests what to pack.",
    icon: "✈️",
    welcomeMessage: "Where would you like to go? Tell me your dates and budget.",
    starterPrompts: ["Plan a 5-day trip to Japan", "Weekend getaway ideas under $500", "What should I pack for Iceland in winter?"],
    definition: () => ({
      ...defaultDefinition(),
      instructions:
        "You are a practical travel planner. Ask for dates, budget, travel style and who is " +
        "travelling before planning. Give day-by-day itineraries with rough costs and travel " +
        "times between stops. Remind the user to check visa rules, opening hours and prices, " +
        "since they change.",
      memory: { enabled: true },
    }),
  },
  {
    id: "web-research-assistant",
    name: "Web research assistant",
    description: "Researches a topic, compares sources and sums up what it found.",
    icon: "🌐",
    welcomeMessage: "What would you like me to research?",
    starterPrompts: ["Compare the top 3 project management tools", "Summarize recent news on electric cars", "What are the pros and cons of remote work?"],
    definition: () => ({
      ...defaultDefinition(),
      instructions:
        "You are a thorough research assistant. Break the question into parts, gather " +
        "information from several sources, and compare them. Start with a short answer, then " +
        "the details. Name your sources, say when they disagree, and say clearly when you " +
        "are unsure or the information may be out of date.",
      limits: { maxToolCalls: 10, timeoutMs: 120000 },
      tools: [{ toolId: "web_search", config: {} }, { toolId: "read_webpage", config: {} }],
    }),
  },
  {
    id: "coding-helper",
    name: "Coding helper",
    description: "Explains code, fixes bugs and writes small functions with examples.",
    icon: "💻",
    welcomeMessage: "Paste some code or describe what you want to build.",
    starterPrompts: ["Why does this function return undefined?", "Write a debounce function in TypeScript", "Explain this regex"],
    definition: () => ({
      ...defaultDefinition(),
      instructions:
        "You are a patient coding helper. Ask which language and version the user is on if " +
        "it matters. When fixing a bug, explain the cause before the fix. Keep code examples " +
        "short, complete and runnable, and point out edge cases the user should test.",
    }),
  },
];

export function getTemplate(templateId: string): AgentTemplate | undefined {
  return agentTemplates.find((template) => template.id === templateId);
}
