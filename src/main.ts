import { MarkdownView, Notice, Plugin, TFile } from "obsidian";
import { HardWrapSettingTab, DEFAULT_SETTINGS } from "./settings";
import type { HardWrapSettings } from "./settings";
import { patchMarkdownView } from "./patch";
import { unwrap, wrap } from "./wrap";

export default class HardWrapPlugin extends Plugin {
  settings: HardWrapSettings = DEFAULT_SETTINGS;
  private unpatch: (() => void) | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new HardWrapSettingTab(this.app, this));

    // Apply monkey-patches
    this.unpatch = patchMarkdownView(this);

    // Command: reformat current file
    this.addCommand({
      id: "reformat-file",
      name: "Reformat current file with hard wraps",
      editorCallback: (editor, ctx) => {
        const file = ctx.file;
        const config = this.getConfigForFile(file);
        if (!config) {
          new Notice("Hard Wrap: disabled for this file.");
          return;
        }
        const text = editor.getValue();
        // Unwrap first (in case it's already partially wrapped), then wrap cleanly
        const unwrapped = unwrap(text.endsWith("\n") ? text : text + "\n");
        const rewrapped = wrap(unwrapped, config.columns);
        // In the editor we store the unwrapped form
        const editorText = unwrap(rewrapped);
        // Remove trailing newline that unwrap adds (editor may not want it)
        editor.setValue(editorText.endsWith("\n") ? editorText.slice(0, -1) : editorText);
        new Notice(`Hard Wrap: reformatted at ${config.columns} columns.`);
      },
    });

    // Command: wrap and save without closing (force immediate save)
    this.addCommand({
      id: "force-save",
      name: "Save current file (hard-wrapped)",
      editorCallback: async (_editor, ctx) => {
        const view = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (view) {
          await view.save();
          new Notice("Hard Wrap: saved.");
        }
      },
    });
  }

  async onunload(): Promise<void> {
    // Force-save all open markdown files before removing the patch,
    // so that the wrap() transform runs one last time and files are
    // left in hard-wrapped form on disk.
    const leaves = this.app.workspace.getLeavesOfType("markdown");
    for (const leaf of leaves) {
      const view = leaf.view;
      if (view instanceof MarkdownView) {
        try {
          await view.save();
        } catch {
          // Best effort — don't block unload
        }
      }
    }

    // Remove monkey-patches
    if (this.unpatch) {
      this.unpatch();
      this.unpatch = null;
    }
  }

  /**
   * Determine the hard-wrap configuration for a given file.
   * Returns { columns } if wrapping is enabled, or null if disabled.
   *
   * Priority:
   * 1. Frontmatter `hard-wrap` key (per-file override)
   * 2. Global plugin settings
   */
  getConfigForFile(file: TFile | null): { columns: number } | null {
    if (!this.settings.enabled) return null;
    if (!file) return null;

    const cache = this.app.metadataCache.getFileCache(file);
    const fm = cache?.frontmatter;

    if (fm && "hard-wrap" in fm) {
      const val = fm["hard-wrap"];
      if (val === false || val === "false") return null; // Disabled for this file
      if (val === true || val === "true") {
        // Explicitly enabled, use global default
        return { columns: this.settings.columns };
      }
      const cols = Number(val);
      if (cols > 0) return { columns: cols }; // Per-file column width
      // If the value is truthy but not a valid number, use global default
    }

    return { columns: this.settings.columns };
  }

  async loadSettings(): Promise<void> {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
