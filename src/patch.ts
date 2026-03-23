import { MarkdownView } from "obsidian";
import { around } from "monkey-around";
import { unwrap, wrap } from "./wrap";
import type HardWrapPlugin from "./main";

/**
 * Monkey-patch MarkdownView.prototype to intercept file load and save.
 *
 * - setViewData: unwrap hard-wrapped text before it reaches the editor.
 * - getViewData: wrap editor text before it goes to disk.
 *
 * Returns an uninstall function that removes the patches.
 */
export function patchMarkdownView(plugin: HardWrapPlugin): () => void {
  const uninstall = around(MarkdownView.prototype, {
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

  return uninstall;
}
