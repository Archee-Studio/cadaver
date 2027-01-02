import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("./skills/cadaver/SKILL.md", import.meta.url));

export default {
  id: "cadaver",
  async setup(ctx: { skill: { transform(change: (editor: { add(skill: object): void }) => void): unknown } }) {
    const text = await readFile(path, "utf8");
    const [, head = "", content = ""] = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/) ?? [];
    const field = (name: string) => head.match(new RegExp(`^${name}: (.+)$`, "m"))?.[1]?.trim() ?? "";
    await ctx.skill.transform((editor) => {
      editor.add({ id: field("name"), name: field("name"), description: field("description"), path, content });
    });
  },
};
