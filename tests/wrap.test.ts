import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { unwrap, wrap } from "../src/wrap.js";

// Helper: strip trailing newline for easier comparison, then re-add
function w(text: string, cols: number): string {
  return wrap(text.endsWith("\n") ? text : text + "\n", cols);
}
function u(text: string): string {
  return unwrap(text.endsWith("\n") ? text : text + "\n");
}

// -----------------------------------------------------------------------
// Basic paragraphs
// -----------------------------------------------------------------------
describe("basic paragraphs", () => {
  it("unwraps a hard-wrapped paragraph into one line", () => {
    const input = "This is a long\nparagraph that has\nbeen hard-wrapped.\n";
    assert.equal(unwrap(input), "This is a long paragraph that has been hard-wrapped.\n");
  });

  it("preserves blank lines between paragraphs", () => {
    const input = "First paragraph\nstill first.\n\nSecond paragraph\nstill second.\n";
    const expected = "First paragraph still first.\n\nSecond paragraph still second.\n";
    assert.equal(unwrap(input), expected);
  });

  it("wraps a long line at the column boundary", () => {
    const input = "This is a fairly long paragraph that should be wrapped at eighty columns for nice display.\n";
    const result = wrap(input, 40);
    for (const line of result.split("\n")) {
      if (line.length > 0) {
        assert.ok(line.length <= 40, `Line too long (${line.length}): "${line}"`);
      }
    }
  });

  it("does not break a single long word", () => {
    const input = "Check https://example.com/very/long/url/that/exceeds/column/width/significantly end.\n";
    const result = wrap(input, 40);
    // The URL should appear intact on some line
    assert.ok(result.includes("https://example.com/very/long/url/that/exceeds/column/width/significantly"));
  });

  it("round-trips: unwrap(wrap(text)) matches unwrap(text)", () => {
    const input = "Here is some text that is fairly long and should be wrapped and then unwrapped back to a single line per paragraph.\n\nAnother paragraph here with more words to fill up space.\n";
    const wrapped = wrap(input, 40);
    const roundTripped = unwrap(wrapped);
    const directUnwrap = unwrap(input);
    assert.equal(roundTripped, directUnwrap);
  });

  it("wrap is idempotent", () => {
    const input = "A simple paragraph with enough words to need wrapping at a reasonable column width.\n";
    const once = wrap(input, 40);
    const twice = wrap(once, 40);
    assert.equal(once, twice);
  });

  it("handles empty file", () => {
    assert.equal(unwrap("\n"), "\n");
    assert.equal(wrap("\n", 80), "\n");
  });

  it("handles file with only a newline", () => {
    assert.equal(unwrap("\n"), "\n");
  });
});

// -----------------------------------------------------------------------
// Frontmatter
// -----------------------------------------------------------------------
describe("frontmatter", () => {
  it("preserves frontmatter verbatim", () => {
    const input = "---\ntitle: My Long Title That Could Theoretically Be Very Long Indeed\nhard-wrap: 80\n---\n\nSome paragraph text.\n";
    const result = wrap(input, 40);
    assert.ok(result.startsWith("---\ntitle: My Long Title That Could Theoretically Be Very Long Indeed\n"));
    assert.ok(result.includes("hard-wrap: 80\n---\n"));
  });

  it("does not wrap content inside frontmatter", () => {
    const input = "---\ndescription: This is a very long description that should absolutely not be wrapped by our plugin because it is YAML.\n---\n\nBody text.\n";
    const result = wrap(input, 40);
    assert.ok(result.includes("description: This is a very long description"));
  });

  it("unwraps body after frontmatter", () => {
    const input = "---\ntitle: Test\n---\n\nFirst line of\na paragraph.\n";
    assert.equal(unwrap(input), "---\ntitle: Test\n---\n\nFirst line of a paragraph.\n");
  });
});

// -----------------------------------------------------------------------
// Code blocks
// -----------------------------------------------------------------------
describe("code blocks", () => {
  it("preserves fenced code blocks (backticks)", () => {
    const input = "```\nThis is code that should not\nbe joined into one line.\n```\n";
    assert.equal(unwrap(input), input);
    assert.equal(wrap(input, 20), input);
  });

  it("preserves fenced code blocks (tildes)", () => {
    const input = "~~~\nCode here\nmore code\n~~~\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves code block with info string", () => {
    const input = "```python\ndef foo():\n    return 42\n```\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves indented code blocks", () => {
    const input = "    This is indented code\n    that should stay as-is.\n";
    assert.equal(unwrap(input), input);
  });

  it("does not treat indented text as code when preceded by paragraph", () => {
    // Indented code needs a blank line before it; if preceded by paragraph
    // text, it's a continuation. But our simple heuristic checks
    // paragraphBuffer === null, so this should work:
    const input = "Normal text.\n\n    Indented code.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Headings
// -----------------------------------------------------------------------
describe("headings", () => {
  it("ATX headings are never joined with adjacent text", () => {
    const input = "# Heading\n\nParagraph after\nheading.\n";
    const expected = "# Heading\n\nParagraph after heading.\n";
    assert.equal(unwrap(input), expected);
  });

  it("preserves setext heading underlines", () => {
    const input = "My Heading\n==========\n\nParagraph.\n";
    assert.equal(unwrap(input), input);
  });

  it("setext heading with --- is not confused with thematic break", () => {
    const input = "My Heading\n----------\n\nParagraph.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Lists
// -----------------------------------------------------------------------
describe("lists", () => {
  it("unwraps continuation lines in unordered list items", () => {
    const input = "- This is a list item\n  that continues on\n  the next line.\n";
    const expected = "- This is a list item that continues on the next line.\n";
    assert.equal(unwrap(input), expected);
  });

  it("unwraps continuation lines in ordered list items", () => {
    const input = "1. First item that is\n   quite long.\n2. Second item.\n";
    const expected = "1. First item that is quite long.\n2. Second item.\n";
    assert.equal(unwrap(input), expected);
  });

  it("wraps long list items", () => {
    const input = "- This is a list item with enough text that it should be wrapped at the column boundary.\n";
    const result = wrap(input, 40);
    const lines = result.trimEnd().split("\n");
    assert.ok(lines[0].startsWith("- "));
    for (let i = 1; i < lines.length; i++) {
      assert.ok(lines[i].startsWith("  "), `Continuation line not indented: "${lines[i]}"`);
    }
  });

  it("preserves nested lists", () => {
    const input = "- Outer item\n  - Inner item that is\n    a continuation.\n";
    const result = unwrap(input);
    assert.ok(result.includes("- Outer item"));
    assert.ok(result.includes("  - Inner item that is a continuation."));
  });

  it("handles loose list items (blank line between items)", () => {
    const input = "- First item.\n\n- Second item.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Blockquotes
// -----------------------------------------------------------------------
describe("blockquotes", () => {
  it("unwraps paragraphs inside blockquotes", () => {
    const input = "> This is a blockquote\n> that spans multiple\n> lines.\n";
    const expected = "> This is a blockquote that spans multiple lines.\n";
    assert.equal(unwrap(input), expected);
  });

  it("wraps long blockquote text", () => {
    const input = "> This is a blockquote with enough text that it should definitely be wrapped at the column boundary.\n";
    const result = wrap(input, 40);
    const lines = result.trimEnd().split("\n");
    for (const line of lines) {
      assert.ok(line.startsWith("> "), `BQ line missing prefix: "${line}"`);
      assert.ok(line.length <= 40, `BQ line too long (${line.length}): "${line}"`);
    }
  });

  it("preserves blank lines inside blockquotes", () => {
    const input = "> First paragraph.\n> \n> Second paragraph.\n";
    // After unwrap, should still have two paragraphs
    const result = unwrap(input);
    assert.ok(result.includes("> First paragraph."));
    assert.ok(result.includes("> Second paragraph."));
  });

  it("handles nested blockquotes", () => {
    const input = "> > Nested quote\n> > continues here.\n";
    const result = unwrap(input);
    assert.ok(result.includes("> > Nested quote continues here."));
  });

  it("handles callouts", () => {
    const input = "> [!note]\n> This is a callout\n> with wrapped text.\n";
    const result = unwrap(input);
    assert.ok(result.includes("> [!note]"));
    assert.ok(result.includes("> This is a callout with wrapped text."));
  });
});

// -----------------------------------------------------------------------
// Tables
// -----------------------------------------------------------------------
describe("tables", () => {
  it("preserves table rows verbatim", () => {
    const input = "| Col A | Col B |\n| ----- | ----- |\n| data  | more  |\n";
    assert.equal(unwrap(input), input);
    assert.equal(wrap(input, 20), input);
  });

  it("does not join table rows with surrounding text", () => {
    const input = "Paragraph before.\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\nParagraph after.\n";
    const result = unwrap(input);
    assert.ok(result.includes("| A | B |"));
    assert.ok(result.includes("Paragraph before."));
    assert.ok(result.includes("Paragraph after."));
  });
});

// -----------------------------------------------------------------------
// Hard line breaks
// -----------------------------------------------------------------------
describe("hard line breaks", () => {
  it("preserves trailing backslash hard breaks", () => {
    const input = "Line one\\\nLine two.\n";
    const result = unwrap(input);
    // The backslash should prevent joining
    assert.ok(result.includes("Line one\\"));
    assert.ok(result.includes("Line two."));
  });

  it("preserves trailing two-space hard breaks", () => {
    const input = "Line one  \nLine two.\n";
    const result = unwrap(input);
    assert.ok(result.includes("Line one  "));
    assert.ok(result.includes("Line two."));
  });
});

// -----------------------------------------------------------------------
// Inline elements (wrap should not break them)
// -----------------------------------------------------------------------
describe("inline elements", () => {
  it("does not break a link across lines", () => {
    const input = "See [the documentation](https://example.com/very/long/path/to/docs) for details.\n";
    const result = wrap(input, 40);
    assert.ok(result.includes("[the documentation](https://example.com/very/long/path/to/docs)"));
  });

  it("does not break inline code across lines", () => {
    const input = "Use the `very_long_function_name_that_is_quite_extended()` function.\n";
    const result = wrap(input, 40);
    assert.ok(result.includes("`very_long_function_name_that_is_quite_extended()`"));
  });

  it("does not break an image across lines", () => {
    const input = "Here is ![an image](https://example.com/very/long/image/path.png) in text.\n";
    const result = wrap(input, 40);
    assert.ok(result.includes("![an image](https://example.com/very/long/image/path.png)"));
  });
});

// -----------------------------------------------------------------------
// Footnotes
// -----------------------------------------------------------------------
describe("footnotes", () => {
  it("unwraps footnote definition continuations", () => {
    const input = "[^1]: This is a footnote\n      that continues.\n";
    const expected = "[^1]: This is a footnote that continues.\n";
    assert.equal(unwrap(input), expected);
  });

  it("wraps long footnote definitions", () => {
    const input = "[^1]: This is a footnote with enough text to need wrapping at a reasonable column width.\n";
    const result = wrap(input, 40);
    const lines = result.trimEnd().split("\n");
    assert.ok(lines[0].startsWith("[^1]: "));
    for (let i = 1; i < lines.length; i++) {
      // Continuation should be indented to match [^1]:_ = 6 chars
      assert.ok(/^ {6}/.test(lines[i]), `Footnote continuation not indented: "${lines[i]}"`);
    }
  });
});

// -----------------------------------------------------------------------
// Thematic breaks
// -----------------------------------------------------------------------
describe("thematic breaks", () => {
  it("preserves --- thematic break", () => {
    const input = "Paragraph one.\n\n---\n\nParagraph two.\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves *** thematic break", () => {
    const input = "Paragraph one.\n\n***\n\nParagraph two.\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// HTML blocks
// -----------------------------------------------------------------------
describe("HTML blocks", () => {
  it("preserves HTML block content", () => {
    const input = "<div>\nThis should not be\njoined together.\n</div>\n";
    assert.equal(unwrap(input), input);
  });

  it("preserves HTML comments", () => {
    const input = "<!-- This is a\nmultiline comment -->\n";
    assert.equal(unwrap(input), input);
  });
});

// -----------------------------------------------------------------------
// Mixed content
// -----------------------------------------------------------------------
describe("mixed content", () => {
  it("handles a complex document", () => {
    const input = [
      "---",
      "title: Test",
      "---",
      "",
      "# Introduction",
      "",
      "This is a paragraph that",
      "has been hard-wrapped at",
      "a short line width.",
      "",
      "- List item one that",
      "  continues here.",
      "- Item two.",
      "",
      "> A blockquote that",
      "> spans lines.",
      "",
      "```",
      "code stays",
      "exactly as is",
      "```",
      "",
      "| A | B |",
      "| - | - |",
      "| 1 | 2 |",
      "",
      "Final paragraph.",
      "",
    ].join("\n");

    const unwrapped = unwrap(input);

    // Paragraph joined
    assert.ok(unwrapped.includes("This is a paragraph that has been hard-wrapped at a short line width."));
    // List item joined
    assert.ok(unwrapped.includes("- List item one that continues here."));
    // Blockquote joined
    assert.ok(unwrapped.includes("> A blockquote that spans lines."));
    // Code preserved
    assert.ok(unwrapped.includes("code stays\nexactly as is"));
    // Table preserved
    assert.ok(unwrapped.includes("| A | B |"));
    // Heading preserved
    assert.ok(unwrapped.includes("# Introduction"));
    // Frontmatter preserved
    assert.ok(unwrapped.includes("title: Test"));
  });

  it("round-trips a complex document", () => {
    const original = [
      "---",
      "title: Test",
      "---",
      "",
      "# Introduction",
      "",
      "This is a paragraph with enough text to demonstrate wrapping and unwrapping in a realistic scenario.",
      "",
      "- A list item with enough text to demonstrate wrapping within a list context.",
      "- Short item.",
      "",
      "> A blockquote with enough text to demonstrate wrapping within a blockquote context properly.",
      "",
      "```python",
      "def long_function_name(argument_one, argument_two, argument_three):",
      "    pass",
      "```",
      "",
      "| Column A | Column B | Column C |",
      "| -------- | -------- | -------- |",
      "| data     | more     | extra    |",
      "",
      "[^1]: A footnote with enough text to show that wrapping works for footnotes too.",
      "",
    ].join("\n");

    const wrapped = wrap(original, 60);
    const unwrapped = unwrap(wrapped);
    const rewrapped = wrap(unwrapped, 60);

    // wrap(unwrap(wrap(x))) === wrap(x)
    assert.equal(rewrapped, wrapped);
  });
});

// -----------------------------------------------------------------------
// Windows line endings
// -----------------------------------------------------------------------
describe("line endings", () => {
  it("handles \\r\\n line endings", () => {
    const input = "Line one\r\nline two.\r\n\r\nParagraph two.\r\n";
    const result = unwrap(input);
    assert.equal(result, "Line one line two.\n\nParagraph two.\n");
  });
});
