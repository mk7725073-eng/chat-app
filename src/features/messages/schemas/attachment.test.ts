import { describe, expect, it } from "vitest";
import { fileName, fileProblem, MAX_FILE_BYTES } from "./attachment";

describe("file names", () => {
  it("drops characters that could disguise or move the file", () => {
    expect(fileName.parse("../../bill\u202Efdp.exe")).toBe("....billfdp.exe");
    expect(fileName.parse(" \n ")).toBe("file");
    expect(fileName.parse("बिल 12.pdf")).toBe("बिल 12.pdf");
  });
  it("keeps the extension of a long name", () => {
    const name = fileName.parse(`${"a".repeat(300)}.pdf`);
    expect(name).toHaveLength(200);
    expect(name.endsWith(".pdf")).toBe(true);
  });
});

it("refuses empty and oversized files, with the reason before the name", () => {
  expect(fileProblem({ name: "a.pdf", size: MAX_FILE_BYTES })).toBeNull();
  expect(fileProblem({ name: "a.pdf", size: 0 })).toBe("Khaali file: a.pdf");
  expect(fileProblem({ name: "a.pdf", size: MAX_FILE_BYTES + 1 })).toBe(
    "File bahut badi hai (max 50 MB): a.pdf",
  );
});
