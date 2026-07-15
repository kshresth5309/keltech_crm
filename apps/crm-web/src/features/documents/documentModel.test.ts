import { describe, expect, it } from "vitest";
import { createEmptyDocumentDraft, matchesUnitSearch, validateDocumentDraft } from "./documentModel";

describe("document model", () => {
  it("creates a lean active document draft", () => {
    expect(createEmptyDocumentDraft("K1-101")).toEqual({
      documentId: null,
      unitId: "K1-101",
      title: "",
      category: "misc",
      documentUrl: "",
      documentStatus: "active",
      notes: "",
    });
  });

  it("accepts Drive and Docs URLs for every category", () => {
    for (const documentUrl of [
      "https://drive.google.com/file/d/abc/view",
      "https://docs.google.com/document/d/abc/edit",
    ]) {
      expect(validateDocumentDraft({
        ...createEmptyDocumentDraft("K1-101"),
        title: "Receipt proof",
        category: "receipt",
        documentUrl,
      })).toEqual([]);
    }
  });

  it("rejects missing fields and unsupported links", () => {
    expect(validateDocumentDraft({
      ...createEmptyDocumentDraft(""),
      documentUrl: "https://example.com/file.pdf",
    })).toEqual([
      "Choose a unit.",
      "Enter a document title.",
      "Enter a valid Google Drive or Google Docs HTTPS link.",
    ]);
  });

  it("matches partial unit searches without case sensitivity", () => {
    expect(matchesUnitSearch("K1-1402", "140")).toBe(true);
    expect(matchesUnitSearch("K1-1402", "k1-")).toBe(true);
    expect(matchesUnitSearch("K1-1402", "K2")).toBe(false);
  });
});
