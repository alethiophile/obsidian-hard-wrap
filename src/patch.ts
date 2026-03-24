import { MarkdownView } from "obsidian";
import { around } from "monkey-around";
import { unwrap, wrap } from "./wrap";
import type HardWrapPlugin from "./main";

/**
 * Monkey-patch MarkdownView.prototype to intercept file load, save,
 * and mode switching.
 *
 * - setViewData: unwrap hard-wrapped text before it reaches the editor.
 * - getViewData: wrap editor text before it goes to disk.
 * - setMode: after switching back to the editor, unwrap this.data so the
 *   editor doesn't show hard-wrapped lines.  Obsidian's setMode() calls
 *   editMode.set(this.data) directly (bypassing setViewData), and this.data
 *   contains wrapped text left behind by the save() that runs when leaving
 *   source mode.
 *
 * Returns an uninstall function that removes the patches.
 */
export function patchMarkdownView(plugin: HardWrapPlugin): () => void {
  const uninstallViewData = around(MarkdownView.prototype, {
    setViewData(oldMethod) {
      return function (this: MarkdownView, data: string, clear: boolean) {
        const config = plugin.getConfigForFile(this.file);
        if (config) {
          data = unwrap(data);
        }
        return oldMethod.call(this, data, clear);
      };
    },
    getViewData(oldMethod) {
      return function (this: MarkdownView) {
        const data: string = oldMethod.call(this);
        const config = plugin.getConfigForFile(this.file);
        if (config) {
          return wrap(data, config.columns);
        }
        return data;
      };
    },
  });

  // setMode is an internal method (not in the public typings), so we
  // patch it via a separate `around` call with a type cast.
  const uninstallSetMode = around(
    MarkdownView.prototype as Record<string, any>,
    {
      setMode(oldMethod: (mode: unknown) => Promise<boolean>) {
        return async function (
          this: MarkdownView,
          mode: unknown
        ): Promise<boolean> {
          const result = await oldMethod.call(this, mode);

          // After the mode switch, if we're now in source (editor) mode,
          // this.data may still hold the wrapped text that save() stored.
          // Unwrap it and push the clean version into the editor.
          if (
            result &&
            this.currentMode &&
            (this.currentMode as any).type === "source"
          ) {
            const config = plugin.getConfigForFile(this.file);
            if (config && this.data !== null) {
              const clean = unwrap(this.data);
              if (clean !== this.data) {
                this.data = clean;
                this.currentMode.set(clean, false);
              }
            }
          }

          return result;
        };
      },
    }
  );

  return () => {
    uninstallViewData();
    uninstallSetMode();
  };
}
