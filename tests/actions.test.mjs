import { expect, mock, test } from "bun:test";
import { defaultDefinition } from "@/lib/definition";
import { defaultBuilderDefinition } from "@/modules/workflows/lib/schema";

const user = { id: "owner" };
let writes = 0;
mock.module("@/modules/auth/actions", () => ({ requireAuth: async () => ({user}) }));
mock.module("@/src/prisma/db", () => ({db: {orm: {public: {Agent: {
  where(filter) {
    expect(filter.userId).toBe(user.id);
    return {
      update: async (changes) => {
        writes++;
        return filter.id === "owned" ? changes : null;
      },
      delete: async () => filter.id === "owned" ? {id:filter.id} : null,
      first: async () => null,
    };
  },
  select() {
    return this;
  },
  async create(data) {
    expect(data.userId).toBe(user.id);
    return {id:"created"};
  }
}}}}}));

const { saveAgent, updateAgent, deleteAgent, fetchAgent, createBlankAgent, createFromTemplate } =
  await import("@/modules/agents/actions");

test("owner-scoped actions create, edit and delete only permitted records and fields", async () => {
  expect(await createBlankAgent()).toEqual({id:"created"});
  expect(await createFromTemplate("pr-reviewer")).toEqual({id:"created"});
  await expect(createFromTemplate("not-found")).rejects.toThrow("Template not found");
  const saved = await updateAgent("owned", {userId:"wrong", name:"  test ", starterPrompts:["  ", " yes "]});
  expect(saved).toEqual({name:"test",starterPrompts:["yes"]});
  expect(await fetchAgent("other")).toBeNull();
  expect(await deleteAgent("other")).toBeNull();
  expect(await deleteAgent("owned")).toEqual({id:"owned"});
});

test("save accepts both versions and never silently creates missing records", async () => {
  for (const draftDefinition of [defaultDefinition(),defaultBuilderDefinition()]) {
    const data = { name:"agent",description:"",draftDefinition,canvas:{nodes:[],edges:[]} };
    expect(await saveAgent("owned",data)).toEqual(data);
    await expect(saveAgent("other",data)).rejects.toThrow("Agent not found");
  }
});

test("invalid updates fail before a write, including oversized UTF-8 canvas", async () => {
  const before = writes;
  for (const changes of [{name:" "}, {name:"x".repeat(101)}, {userId:"wrong"}, {starterPrompts:Array(7).fill("x")},
    {draftDefinition:{schemaVersion:3}}, {draftDefinition:{schemaVersion:2}}, {canvas:{text:"🌍".repeat(130000)}}]) {
    await expect(updateAgent("owned",changes)).rejects.toThrow();
  }
  await expect(deleteAgent("")).rejects.toThrow();
  expect(writes).toBe(before);
});
