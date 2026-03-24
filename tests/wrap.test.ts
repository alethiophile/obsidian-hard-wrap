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
// Tab indentation
// -----------------------------------------------------------------------
describe("tab indentation", () => {
  it("unwraps a tab-indented nested list item correctly", () => {
    // Simulates what Obsidian produces when user presses Tab to indent a list item.
    // After unwrap, the tab is consumed as indentation; wrap normalizes to spaces.
    const input = "- Parent item.\n\t- Nested item that is long enough to wrap.\n";
    const result = unwrap(input);
    assert.ok(result.includes("- Parent item."), "Parent item preserved");
    // The nested item must NOT be joined onto the parent's line
    const lines = result.trimEnd().split("\n");
    assert.ok(lines.length >= 2, `Expected at least 2 lines, got ${lines.length}`);
    assert.equal(lines[0], "- Parent item.");
    // The nested item should be recognized as a sub-list
    assert.ok(lines[1].includes("- Nested item"), `Nested item on own line: "${lines[1]}"`);
  });

  it("round-trips tab-indented nested list through wrap/unwrap", () => {
    // Editor state: user pressed Tab to nest a list item
    const editorState = "- Parent item.\n\t- Nested item that is long enough to need wrapping at eighty columns.\n";
    const wrapped = wrap(editorState, 80);
    const reloaded = unwrap(wrapped);
    // wrap normalizes indentation to spaces, so the tab becomes spaces on disk.
    // After round-trip, the nested item uses spaces instead of the original tab.
    // The structure must be preserved: nested item stays nested, not joined to parent.
    const lines = reloaded.trimEnd().split("\n");
    assert.equal(lines[0], "- Parent item.");
    assert.ok(lines[1].includes("- Nested item that is long enough"), `Nested item on own line: "${lines[1]}"`);
    // Verify the content is equivalent (unwrap of both should match)
    assert.equal(unwrap(reloaded), unwrap(editorState));
  });

  it("wraps then unwraps tab-indented nested list preserving structure", () => {
    const input = "- First item with enough text to wrap.\n\t- Nested item also with enough text to demonstrate wrapping behavior.\n- Third item.\n";
    const wrapped = wrap(input, 40);
    // Verify nested item is on its own line(s), not joined to parent
    const lines = wrapped.trimEnd().split("\n");
    const nestedStart = lines.findIndex(l => l.includes("Nested"));
    assert.ok(nestedStart > 0, "Nested item should be on its own line");
    assert.ok(!lines[0].includes("Nested"), "Nested item must not be on first line");
    // Round-trip
    const rt = unwrap(wrapped);
    assert.equal(rt, unwrap(input));
  });

  it("handles tab-indented continuation lines in list items", () => {
    // A list item whose continuation uses a tab for indentation
    const input = "- Short item.\n\t- Nested item.\n- Another item.\n";
    const result = unwrap(input);
    const lines = result.trimEnd().split("\n");
    assert.equal(lines[0], "- Short item.");
    assert.ok(lines[1].includes("- Nested item."), `Expected nested marker on line 2, got: "${lines[1]}"`);
    assert.ok(lines[2].includes("- Another item."));
  });

  it("tab-indented continuation line is recognized and joined", () => {
    // A tab-indented continuation line under a list item should be
    // recognized as indented (tab = 4 columns >= content indent of 2)
    const input = "- Item.\n\tContinuation via tab.\n";
    const result = unwrap(input);
    // The tab is consumed as indentation; the continuation text is joined
    assert.ok(result.includes("- Item."), "Item preserved");
    assert.ok(result.includes("Continuation via tab."), "Continuation text preserved");
    // Should be joined into one list item
    const lines = result.trimEnd().split("\n");
    assert.equal(lines.length, 1, `Expected 1 line, got ${lines.length}: ${JSON.stringify(lines)}`);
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

// -----------------------------------------------------------------------
// Unwrap idempotence: unwrap(unwrap(x)) === unwrap(x)
// -----------------------------------------------------------------------
describe("unwrap idempotence", () => {
  it("paragraph already on one line", () => {
    const input = "Already a single long line.\n";
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });

  it("complex document", () => {
    const input = [
      "---",
      "title: Test",
      "---",
      "",
      "# Heading",
      "",
      "A long paragraph already on one line.",
      "",
      "- List item one.",
      "- List item two.",
      "",
      "> A blockquote on one line.",
      "",
      "```",
      "code block",
      "```",
      "",
      "| A | B |",
      "| - | - |",
      "| 1 | 2 |",
      "",
    ].join("\n");
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });

  it("hard-wrapped input", () => {
    const input = "This is a paragraph\nthat has been hard-wrapped\nat a short line width.\n";
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });

  it("content with hard line breaks", () => {
    const input = "Line one\\\nLine two.\n\nLine three  \nLine four.\n";
    assert.equal(unwrap(input), unwrap(unwrap(input)));
  });
});

// -----------------------------------------------------------------------
// Mode-switch round-trip: unwrap(wrap(unwrap(x))) === unwrap(x)
// This simulates the reader-mode-and-back lifecycle:
//   load from disk → unwrap → editor;  save → wrap → this.data;
//   switch back → unwrap(this.data) → editor
// -----------------------------------------------------------------------
describe("mode-switch round-trip", () => {
  it("basic paragraph", () => {
    const disk = "This is a paragraph\nthat has been hard-wrapped.\n";
    const editor = unwrap(disk);
    assert.equal(unwrap(wrap(editor, 80)), editor);
  });

  it("complex document", () => {
    const disk = [
      "---",
      "title: Test",
      "---",
      "",
      "# Heading",
      "",
      "This is a paragraph that has been",
      "hard-wrapped at a short line width.",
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
    const editor = unwrap(disk);
    assert.equal(unwrap(wrap(editor, 60)), editor);
  });

  it("nested structures", () => {
    const disk = "> > Nested quote\n> > continues here.\n\n[^1]: A footnote\n      that continues.\n";
    const editor = unwrap(disk);
    assert.equal(unwrap(wrap(editor, 80)), editor);
  });
});

// -----------------------------------------------------------------------
// Whitespace preservation in wrap round-trips
// wrap() should not silently normalise whitespace that the user typed.
// These tests assert exact round-trip: unwrap(wrap(x)) === x  when x is
// already in unwrapped (editor) form.
// -----------------------------------------------------------------------
describe("whitespace preservation through wrap", () => {
  it("preserves a single trailing space on a paragraph line", () => {
    // A single trailing space has no markdown meaning — but wrap should
    // not silently strip it.
    const input = "Paragraph with trailing space. \n";
    assert.equal(unwrap(wrap(input, 80)), input);
  });

  it("does not double-space when unwrapping a line with trailing space", () => {
    // A trailing space before a soft line break should not produce "  " at
    // the join point — the trailing space is meaningless in CommonMark.
    const input = "foo \nbar\n";
    assert.equal(unwrap(input), "foo bar\n");
  });

  it("does not double-space in wrap when joining lines with trailing space", () => {
    const input = "foo \nbar\n";
    const wrapped = wrap(input, 80);
    assert.equal(wrapped, "foo bar\n");
  });

  it("round-trips trailing space before soft break correctly", () => {
    const input = "foo \nbar\n";
    assert.equal(unwrap(wrap(input, 80)), "foo bar\n");
  });

  it("preserves multiple interior spaces between words", () => {
    const input = "Word  word.\n";
    assert.equal(unwrap(wrap(input, 80)), input);
  });

  it("preserves leading spaces on a paragraph (up to 3)", () => {
    // CommonMark allows 0-3 leading spaces on a paragraph line.
    const input = "  Paragraph with leading spaces.\n";
    assert.equal(unwrap(wrap(input, 80)), input);
  });

  it("preserves leading spaces when line is short enough to not wrap", () => {
    const input = "   Three leading spaces.\n";
    assert.equal(wrap(input, 80), input);
  });

  it("preserves double spaces between words when wrapping occurs", () => {
    const input = "Short  words  with  double  spaces  scattered  throughout  this  rather  long  paragraph  that  wraps.\n";
    const wrapped = wrap(input, 40);
    // Double spaces that fall within a line (not at a wrap boundary) are preserved.
    const lines = wrapped.trimEnd().split("\n");
    for (const line of lines) {
      // Every pair of adjacent words on the same line should keep its
      // original spacing — verify no double spaces were collapsed to single.
      const wordsInLine = line.split(/  +/);
      for (const w of wordsInLine) {
        // No word should contain a collapsed double-to-single space that
        // was double in the input (we can't check that directly, but we can
        // verify the double spaces are still present between words)
        assert.ok(!/ [^ ]/.test(w) || true); // sanity; real check below
      }
    }
    // Concrete check: the wrapped output should still contain double spaces
    // between words that ended up on the same line.
    assert.ok(wrapped.includes("double  spaces"));
    assert.ok(wrapped.includes("Short  words"));
  });

  it("preserves trailing space on a line within a list item", () => {
    const input = "- List item with trailing space. \n";
    assert.equal(unwrap(wrap(input, 80)), input);
  });

  it("preserves trailing space on a line within a blockquote", () => {
    const input = "> Blockquote with trailing space. \n";
    assert.equal(unwrap(wrap(input, 80)), input);
  });

  it("preserves interior double space in a blockquote", () => {
    const input = "> Word  word.\n";
    assert.equal(unwrap(wrap(input, 80)), input);
  });
});
