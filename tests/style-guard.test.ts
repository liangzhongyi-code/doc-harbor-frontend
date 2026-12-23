import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { DEFAULT_THEME, THEMES } from '../src/stores/app';

const srcDir = path.resolve(__dirname, '../src');
const stylesDir = path.join(srcDir, 'styles');

function listFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...listFiles(full, exts));
    else if (exts.some(ext => entry.name.endsWith(ext))) results.push(full);
  }
  return results;
}

describe('企業級樣式架構守門檢查', () => {
  it('舊版單一 styles.css 已移除，main.ts 依三層架構載入樣式', () => {
    expect(fs.existsSync(path.join(srcDir, 'styles.css'))).toBe(false);
    const main = fs.readFileSync(path.join(srcDir, 'main.ts'), 'utf8');
    expect(main).toContain("import './styles/tokens.css'");
    expect(main).toContain("import './styles/base.css'");
    expect(main).toContain("import './styles/shell.css'");
    expect(main).toContain("import './styles/primitives.css'");
    expect(main).not.toContain('./styles.css');
  });

  it('預設主題為深色夜晚，且所有主題皆在 tokens.css 定義', () => {
    expect(DEFAULT_THEME).toBe('dark');
    const tokens = fs.readFileSync(path.join(stylesDir, 'tokens.css'), 'utf8');
    for (const theme of THEMES) {
      expect(tokens).toContain(`[data-theme='${theme}']`);
    }
  });

  it('除 tokens.css 外，其他 CSS 層不得出現硬編碼色碼 (#hex / rgb / rgba)', () => {
    const cssFiles = listFiles(stylesDir, ['.css']).filter(file => path.basename(file) !== 'tokens.css');
    expect(cssFiles.length).toBeGreaterThanOrEqual(6);
    const colorPattern = /#[0-9a-fA-F]{3,8}\b|rgba?\(/g;
    for (const file of cssFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(colorPattern) || [];
      expect(matches, `${path.basename(file)} 含有硬編碼色碼`).toEqual([]);
    }
  });

  it('Vue 元件不得殘留 <style> 標籤、靜態 inline style="..." 或未納管硬編碼色碼', () => {
    const vueFiles = listFiles(srcDir, ['.vue']);
    expect(vueFiles.length).toBeGreaterThanOrEqual(20);
    for (const file of vueFiles) {
      const name = path.basename(file);
      const content = fs.readFileSync(file, 'utf8');
      // ReadingContent.vue embeds an isolated CSP-sandboxed SVG HTML string for safe rendering.
      if (name !== 'ReadingContent.vue') {
        expect(content, `${name} 不應包含 <style> 區塊`).not.toMatch(/<style[\s>]/i);
        expect(content, `${name} 不應包含硬編碼色碼`).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      }
      expect(content, `${name} 不應包含靜態 inline style="..."`).not.toMatch(/(?<![:\w])style="/);
    }
  });

  it('App.vue 已掛載企業級 AppShell（左側導覽欄與頂欄）', () => {
    const appVue = fs.readFileSync(path.join(srcDir, 'App.vue'), 'utf8');
    expect(appVue).toContain('class="app-shell"');
    expect(appVue).toContain('class="nav-rail"');
    expect(appVue).toContain('class="topbar"');
  });
});
