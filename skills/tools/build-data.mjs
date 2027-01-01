#!/usr/bin/env node
/**
 * Skills 硬技能体系 - 数据构建脚本
 *
 * 用法（在站点根目录执行）：
 *   node tools/build-data.mjs
 *
 * 输入：data/source/*.md（两份 2026 统一版源文档）
 * 输出：data/computer.js、data/mechanical.js
 *
 * 说明：
 *   - 解析 Markdown 的模块树（## 模块 / ### 分组 / 列表条目 / 加粗子分组）
 *   - 解析「分类总表」（### A 语言 下的两列表格）
 *   - 条目按顿号「、」与分号「；」切分，括号内的分隔符不切分
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(__dirname, '..');
const sourceDir = path.join(siteRoot, 'data', 'source');
const outDir = path.join(siteRoot, 'data');

const DOMAIN_CONFIG = [
  { id: 'computer', name: '计算机', source: '计算机硬技能体系_2026_统一版.md' },
  { id: 'mechanical', name: '机械', source: '机械硬技能体系_2026_统一版.md' }
];

/** 拆分「、」「；」条目，括号内部的字符不拆分。 */
function splitItems(text) {
  const items = [];
  let current = '';
  let depth = 0;
  for (const ch of text) {
    if (ch === '（' || ch === '(') depth += 1;
    else if (ch === '）' || ch === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && (ch === '、' || ch === '；')) {
      if (current.trim()) items.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) items.push(current.trim());
  return items;
}

function addUnique(list, values) {
  for (const value of values) {
    if (value && !list.includes(value)) list.push(value);
  }
}

function appendText(existing, extra) {
  return existing ? `${existing} ${extra}` : extra;
}

function normalizeKey(value) {
  return String(value).trim().replace(/\s+/g, ' ').toLowerCase();
}

function parseDocument(text, config) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const domain = {
    id: config.id,
    name: config.name,
    title: '',
    intro: '',
    tablesIntro: '',
    source: `data/source/${config.source}`,
    sections: [],
    tables: []
  };

  let inTables = false;
  let context = 'domain';
  let currentSection = null;
  let currentGroup = null;
  let currentTable = null;
  let currentBlock = null;

  const warnings = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('# ')) {
      domain.title = line.slice(2).trim();
      continue;
    }

    if (line.startsWith('## ')) {
      let title = line.slice(3).trim();
      if (title === '分类总表') {
        inTables = true;
        context = 'tablesRoot';
        currentSection = null;
        currentGroup = null;
        currentTable = null;
        currentBlock = null;
        continue;
      }
      inTables = false;
      context = 'section';
      const numbered = title.match(/^(\d+)\.\s*(.+)$/);
      const section = {
        id: String(domain.sections.length + 1),
        num: numbered ? numbered[1] : null,
        title: numbered ? numbered[2] : title,
        desc: '',
        groups: []
      };
      domain.sections.push(section);
      currentSection = section;
      currentGroup = null;
      currentTable = null;
      currentBlock = null;
      continue;
    }

    if (line.startsWith('### ')) {
      const title = line.slice(4).trim();
      if (inTables) {
        const lettered = title.match(/^([A-Z])\s+(.+)$/);
        const table = lettered
          ? { id: lettered[1], title: lettered[2], desc: '', columns: [], rows: [] }
          : {
              id: String.fromCharCode(65 + domain.tables.length),
              title,
              desc: '',
              columns: [],
              rows: []
            };
        domain.tables.push(table);
        currentTable = table;
        context = 'table';
      } else {
        if (!currentSection) {
          warnings.push(`分组「${title}」缺少所属模块，已忽略`);
          continue;
        }
        const group = {
          id: `${currentSection.id}-${currentSection.groups.length + 1}`,
          title,
          desc: '',
          blocks: []
        };
        currentSection.groups.push(group);
        currentGroup = group;
        currentBlock = null;
        context = 'group';
      }
      continue;
    }

    if (line.startsWith('>')) {
      const quote = line.replace(/^>\s?/, '').trim();
      if (!quote) continue;
      if (context === 'tablesRoot') domain.tablesIntro = appendText(domain.tablesIntro, quote);
      else if (context === 'table' && currentTable) currentTable.desc = appendText(currentTable.desc, quote);
      else if (context === 'group' && currentGroup) currentGroup.desc = appendText(currentGroup.desc, quote);
      else if (context === 'section' && currentSection) currentSection.desc = appendText(currentSection.desc, quote);
      else domain.intro = appendText(domain.intro, quote);
      continue;
    }

    // **子分组标签**（出现在 Web 开发各分组内）
    const bold = line.match(/^\*\*(.+?)\*\*$/);
    if (bold) {
      if (currentGroup) {
        currentBlock = { label: bold[1].trim(), items: [] };
        currentGroup.blocks.push(currentBlock);
      }
      continue;
    }

    // 列表条目
    if (line.startsWith('- ')) {
      if (!currentGroup) continue;
      let content = line.slice(2).trim();
      // 「标签：条目1、条目2」形式的行，把标签转为子分组
      const labeled = content.match(/^([^：]{1,30})：\s*(.+)$/);
      if (labeled) {
        currentBlock = { label: labeled[1].trim(), items: [] };
        currentGroup.blocks.push(currentBlock);
        content = labeled[2].trim();
      }
      if (!currentBlock) {
        currentBlock = { label: '', items: [] };
        currentGroup.blocks.push(currentBlock);
      }
      addUnique(currentBlock.items, splitItems(content));
      continue;
    }

    // 分类总表表格
    if (inTables && line.startsWith('|')) {
      if (!currentTable) continue;
      if (/^\|?[\s:|-]+\|?$/.test(line)) continue; // 分隔行
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((cell) => cell.trim());
      if (!currentTable.columns.length) {
        currentTable.columns = cells;
        continue;
      }
      if (cells.length >= 2) {
        const row = { category: cells[0], items: [] };
        addUnique(row.items, splitItems(cells.slice(1).join('、')));
        currentTable.rows.push(row);
      }
      continue;
    }

    warnings.push(`未识别的行：${line.slice(0, 40)}${line.length > 40 ? '…' : ''}`);
  }

  // 清理空块
  for (const section of domain.sections) {
    for (const group of section.groups) {
      group.blocks = group.blocks.filter((block) => block.items.length > 0);
    }
  }
  for (const table of domain.tables) {
    table.rows = table.rows.filter((row) => row.items.length > 0);
  }

  return { domain, warnings };
}

function summarize(domain) {
  const keys = new Set();
  let groups = 0;
  let moduleItems = 0;
  let tableItems = 0;

  for (const section of domain.sections) {
    for (const group of section.groups) {
      groups += 1;
      for (const block of group.blocks) {
        moduleItems += block.items.length;
        for (const item of block.items) keys.add(normalizeKey(item));
      }
    }
  }
  for (const table of domain.tables) {
    for (const row of table.rows) {
      tableItems += row.items.length;
      for (const item of row.items) keys.add(normalizeKey(item));
    }
  }

  return {
    modules: domain.sections.length,
    groups,
    tables: domain.tables.length,
    moduleItems,
    tableItems,
    uniqueItems: keys.size
  };
}

function writeDomainFile(domain) {
  const file = path.join(outDir, `${domain.id}.js`);
  // 紧凑输出可显著减小浏览器需要下载和解析的数据体积；生成内容仍保持完整、确定。
  const json = JSON.stringify(domain)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const content = `/* 本文件由 tools/build-data.mjs 自动生成，请勿手动编辑。\n * 数据来源：${domain.source} */\n(function (root) {\n  var domains = root.SKILL_DOMAINS || (root.SKILL_DOMAINS = []);\n  domains.push(${json});\n})(typeof window !== 'undefined' ? window : globalThis);\n`;
  fs.writeFileSync(file, content, 'utf8');
  return file;
}

function main() {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`找不到源文档目录：${sourceDir}`);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const report = [];
  for (const config of DOMAIN_CONFIG) {
    const sourceFile = path.join(sourceDir, config.source);
    if (!fs.existsSync(sourceFile)) {
      throw new Error(`找不到源文档：${sourceFile}`);
    }
    const text = fs.readFileSync(sourceFile, 'utf8');
    const { domain, warnings } = parseDocument(text, config);
    const stats = summarize(domain);
    domain.stats = stats;
    const outputFile = writeDomainFile(domain);
    report.push({
      domain,
      stats,
      warnings,
      outputFile
    });
  }

  console.log('Skills 数据构建完成：');
  for (const { domain, stats, warnings, outputFile } of report) {
    console.log(
      `- [${domain.id}] ${domain.title}：${stats.modules} 个模块 / ${stats.groups} 个分组 / ${stats.tables} 张分类总表 / ${stats.uniqueItems} 个唯一条目`
    );
    console.log(`  输出：${path.relative(siteRoot, outputFile)}`);
    if (warnings.length) {
      console.warn(`  警告 ${warnings.length} 条：`);
      for (const warning of warnings.slice(0, 20)) console.warn(`    ${warning}`);
    }
  }
}

main();
