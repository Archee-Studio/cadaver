import { expect, test } from "bun:test";
import { key, tag } from "./layers.js";

const pairs = (...rows) => rows.flat().join("\n") + "\n";
const drawing = pairs(
  [0, "SECTION", 2, "TABLES", 0, "LAYER", 2, "Nét đậm", 62, 1, 420, 255],
  [0, "LAYER", 2, "HIDDEN", 62, -3, 0, "ENDSEC"],
  [0, "SECTION", 2, "ENTITIES", 0, "LINE", 8, "HIDDEN", 62, 5, 10, 0, 0, "ENDSEC", 0, "EOF"],
);
const run = (off) => {
  const { data, names } = tag(new TextEncoder().encode(drawing), off);
  return { text: new TextDecoder().decode(data), names };
};
const colour = (i) => String(parseInt(key(i).slice(1), 16));

test("gives every layer its own colour and keeps hidden layers hidden", () => {
  const { text, names } = run();
  expect(names).toEqual(["Nét đậm", "HIDDEN"]);
  expect(text).toContain(`62\n7\n420\n${colour(0)}\n`);
  expect(text).toContain(`62\n-7\n420\n${colour(1)}\n`);
  expect(text).toContain("LINE\n8\nHIDDEN\n10\n0\n");
});

test("turns a layer off and keeps the real colours", () => {
  const { text } = run([0]);
  expect(text).toContain("62\n-1\n420\n255\n");
  expect(text).toContain("62\n-3\n");
  expect(text).toContain("HIDDEN\n62\n5\n");
});
