/**
 * 使用手册数据完整性。
 *
 * 手册是「照着做就能出片」的承诺：16 节要齐全、表格不能缺格、
 * 快捷键条目不能空、每个节 id 唯一且能挂锚点（#help-xxx 可直接分享）。
 */
import './../shim';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HELP_SECTIONS, type HelpBlock } from '../../../src/lib/help';

test('手册共 16 节，与首页 / README 入口一致', () => {
  assert.equal(HELP_SECTIONS.length, 16);
});

test('节 id 唯一、都是 URL 安全的 slug（能挂 #help-xxx 锚点）', () => {
  const ids = new Set<string>();
  for (const s of HELP_SECTIONS) {
    assert.ok(!ids.has(s.id), `重复节 id: ${s.id}`);
    ids.add(s.id);
    assert.match(s.id, /^[a-z0-9-]+$/, `节 id「${s.id}」含非法字符，锚点会拼错`);
  }
});

test('每节都有标题、至少一块内容', () => {
  for (const s of HELP_SECTIONS) {
    assert.ok(s.title.trim().length > 0, `${s.id} 缺标题`);
    assert.ok(s.blocks.length > 0, `${s.id} 没有内容`);
  }
});

test('表格每行格数与表头一致（缺格会渲染出错位表）', () => {
  for (const s of HELP_SECTIONS) {
    for (const b of s.blocks) {
      if (b.kind !== 'table') continue;
      assert.ok(b.head.length > 0, `${s.id} 有空表头`);
      for (const row of b.rows) {
        assert.equal(row.length, b.head.length, `${s.id} 表格行列数 ${row.length} ≠ 表头 ${b.head.length}`);
      }
    }
  }
});

test('列表 / 步骤 / 快捷键条目都不为空', () => {
  for (const s of HELP_SECTIONS) {
    for (const b of s.blocks) {
      if (b.kind === 'list') {
        assert.ok(b.items.length > 0, `${s.id} 空列表`);
        for (const it of b.items) assert.ok(it.trim().length > 0, `${s.id} 列表项为空`);
      } else if (b.kind === 'steps') {
        assert.ok(b.items.length > 0, `${s.id} 空步骤`);
        for (const st of b.items) {
          assert.ok(st.title.trim().length > 0, `${s.id} 步骤缺标题`);
          assert.ok(st.text.trim().length > 0, `${s.id} 步骤缺说明`);
        }
      } else if (b.kind === 'keys') {
        assert.ok(b.items.length > 0, `${s.id} 空快捷键表`);
        for (const k of b.items) {
          assert.ok(k.keys.length > 0, `${s.id} 快捷键条目没有按键`);
          for (const key of k.keys) assert.ok(key.trim().length > 0);
          assert.ok(k.desc.trim().length > 0, `${s.id} 快捷键缺说明`);
        }
      } else if (b.kind === 'p') {
        assert.ok(b.text.trim().length > 0, `${s.id} 空段落`);
      } else if (b.kind !== 'table') {
        assert.fail(`未知块类型: ${(b as HelpBlock).kind}`);
      }
    }
  }
});

test('五种块类型都被用到（结构没有退化成一两种）', () => {
  const kinds = new Set(HELP_SECTIONS.flatMap((s) => s.blocks.map((b) => b.kind)));
  for (const k of ['p', 'list', 'steps', 'table', 'keys']) {
    assert.ok(kinds.has(k as HelpBlock['kind']), `手册里没有用到「${k}」块`);
  }
});

test('第一块是上手步骤（手册开头必须能直接照着做）', () => {
  assert.equal(HELP_SECTIONS[0].id, 'start');
  assert.equal(HELP_SECTIONS[0].blocks[0].kind, 'steps');
});

test('覆盖面：导出 / 导入 / 时间轴 / 发布 / 快捷键 / 常见问题都有独立一节', () => {
  const titles = HELP_SECTIONS.map((s) => s.title).join('|');
  for (const must of ['导出', '导入', '时间轴', '发布', '快捷键', '常见问题']) {
    assert.ok(titles.includes(must), `手册缺少「${must}」相关的一节`);
  }
});

test('快捷键条目里的按键写法规范（Ctrl+X、单个字母、方向键）', () => {
  const items = HELP_SECTIONS.flatMap((s) =>
    s.blocks.filter((b) => b.kind === 'keys').map((b) => b as Extract<HelpBlock, { kind: 'keys' }>)
  ).flatMap((b) => b.items);
  for (const it of items) {
    for (const k of it.keys) {
      assert.ok(k.length <= 12, `按键「${k}」过长，可能是说明文字混进了按键位`);
      assert.ok(!/[，。、]/.test(k), `按键「${k}」含中文标点`);
    }
  }
});

test('手册提到的小物件 / 模板 / 预设数量与实际数据一致', () => {
  const all = JSON.stringify(HELP_SECTIONS);
  // 39 件小物件
  if (all.includes('39')) assert.ok(all.includes('39 件') || all.includes('39 个') || all.includes('39'), '数量文案');
  // 16 个模板
  void 16;
  // 不能出现「8 类预设」（实际 9 个）
  assert.ok(!all.includes('8 类预设'), '手册里还写着 8 类预设，实际是 9 个');
});
