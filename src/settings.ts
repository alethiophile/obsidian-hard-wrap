import { App, PluginSettingTab, Setting } from "obsidian";
import type HardWrapPlugin from "./main";

export interface HardWrapSettings {
  enabled: boolean;
  columns: number;
}

export const DEFAULT_SETTINGS: HardWrapSettings = {
  enabled: true,
  columns: 80,
};

export class HardWrapSettingTab extends PluginSettingTab {
  plugin: HardWrapPlugin;

  constructor(app: App, plugin: HardWrapPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("Enable hard-wrapping")
      .setDesc("Globally enable or disable hard-wrapping on save.")
      .addToggle((toggle) =>
        toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        })
      );

    new Setting(containerEl)
      .setName("Column width")
      .setDesc("Default number of columns to hard-wrap at (40–200).")
      .addText((text) =>
        text
          .setPlaceholder("80")
          .setValue(String(this.plugin.settings.columns))
          .onChange(async (value) => {
            const num = parseInt(value, 10);
            if (!isNaN(num) && num >= 40 && num <= 200) {
              this.plugin.settings.columns = num;
              await this.plugin.saveSettings();
            }
          })
      );

    containerEl.createEl("p", {
      text: 'Per-file override: add "hard-wrap: 80" (or any column width) to a file\'s frontmatter. Use "hard-wrap: false" to disable for a specific file.',
      cls: "setting-item-description",
    });
  }
}
