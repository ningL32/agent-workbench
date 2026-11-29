'use strict';

/**
 * spec-process.test.js — 变更分级工作流守卫（v2.9.101，章程见 specs/README.md）
 *
 * 口径：CI 硬门禁，只查 HEAD 提交——
 *   - feat: 提交信息须带 [spec NNN] 且 specs 下 NNN- 目录的 proposal.md 已在树中（提案先落盘、后实现）
 *   - fix:  提交须含测试文件改动（回归测试先红后绿）
 *   - 豁免前缀 skip-spec: / skip-test: 显式放行；docs:/chore:/release:/test:/ci: 不判定
 *
 * 结构：纯函数核心 guard(…)（可注入验证）+ 真实用例（读 HEAD 做端到端判定）。
 * 纯函数用例即注入验证：违规输入必报、合规输入必零误报。
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

/**
 * 按提交消息与文件清单判违规。
 * @param {{message:string, filesChanged?:string[], specsInTree?:string[]}} c
 *   message      HEAD 提交标题（首行）
 *   filesChanged 该提交改动的文件路径（git show --name-only）
 *   specsInTree  树中 specs/ 下的路径（相对 specs/ 根，如 '001-spec-workflow/proposal.md'）
 * @returns {string[]} 违规列表（空 = 通过）
 */
function guard({ message, filesChanged, specsInTree }) {
  const violations = [];
  const msg = String(message || '').trim();
  const files = Array.isArray(filesChanged) ? filesChanged : [];
  const specs = Array.isArray(specsInTree) ? specsInTree : [];

  // 豁免与不判定前缀（跳过整个守卫）
  if (/^(skip-spec|skip-test|docs|chore|release|test|ci)(\(|:|\s)/i.test(msg)) return violations;

  const isFeat = /^feat(\(|:|\s)/i.test(msg);
  const isFix = /^fix(\(|:|\s)/i.test(msg);

  if (isFeat) {
    const m = /\[spec\s*(\d+)\]/i.exec(msg);
    const n = m && m[1];
    const landed = n && specs.some((p) => p.startsWith(`${n}-`) && /proposal\.md$/i.test(p));
    if (!m) violations.push('feat 提交须带 [spec NNN] 标记——先把 specs/NNN-slug/proposal.md 落盘并经批准（豁免：改用 skip-spec: 前缀）');
    else if (!landed) violations.push(`信息标注了 [spec ${n}] 但 specs/${n}-*/proposal.md 不在树中——提案须先落盘`);
  }

  if (isFix) {
    const hasTest = files.some((f) => /(^|\/)(tests?\/)/.test(f) || (/\.test\.[cm]?js$/i.test(f)));
    if (!hasTest) {
      violations.push('bug 修复必须带回归测试改动（先红后绿——先写一个会失败的测试锁定 bug）；确实无法测的改用 skip-test: 前缀并写明原因');
    }
  }
  return violations;
}

// ------------------------------------------------------------------ 注入验证（违规必报、合规必过）

test('feat：缺 [spec N] 标记 → 报违规并给出豁免出路', () => {
  const v = guard({ message: 'feat(research): 某新功能', specsInTree: ['001-spec-workflow/proposal.md'] });
  assert.equal(v.length, 1);
  assert.match(v[0], /\[spec NNN\]/);
  assert.match(v[0], /skip-spec/);
});

test('feat：有标记但 proposal 未落盘 → 报违规（提案先行，不许事后补标）', () => {
  const v = guard({ message: 'feat(x): y [spec 002]', specsInTree: ['001-spec-workflow/proposal.md'] });
  assert.equal(v.length, 1);
  assert.match(v[0], /002-\*\/proposal\.md 不在树中/);
});

test('feat：标记 + 对应 proposal 已落盘 → 通过', () => {
  const v = guard({
    message: 'feat(workflow): x [spec 001]',
    filesChanged: ['test/a.test.js'],
    specsInTree: ['001-spec-workflow/proposal.md', '_template-proposal.md'],
  });
  assert.deepEqual(v, []);
});

test('fix：不含测试改动 → 报违规并提示先红后绿纪律', () => {
  const v = guard({ message: 'fix(settings): 修复某空指针', filesChanged: ['lib/settings.js'] });
  assert.equal(v.length, 1);
  assert.match(v[0], /先红后绿/);
});

test('fix：含测试文件改动（test/ 目录或 *.test.js）→ 通过；skip-test: 显式豁免 → 通过', () => {
  assert.deepEqual(guard({ message: 'fix(x): y', filesChanged: ['lib/a.js', 'test/a.test.js'] }), []);
  assert.deepEqual(guard({ message: 'fix(x): y', filesChanged: ['web/js/b.js', 'web/test/b.test.mjs'] }), []);
  assert.deepEqual(guard({ message: 'skip-test: fix(x): 环境特定问题无法离线复现，原因=仅生产代理超时', filesChanged: ['lib/a.js'] }), []);
});

test('豁免与不判定前缀：skip-spec: / docs: / chore: / release: 全部放行', () => {
  assert.deepEqual(guard({ message: 'skip-spec: feat(x): 业主拍板紧急上线', specsInTree: [] }), []);
  assert.deepEqual(guard({ message: 'docs(readme): 更新说明' }), []);
  assert.deepEqual(guard({ message: 'chore(release): v2.9.101 版本纪律' }), []);
  assert.deepEqual(guard({ message: 'release: v2.9.101' }), []);
});

// ------------------------------------------------------------------ 真实用例：HEAD 提交的端到端判定

function headCommit() {
  const message = execFileSync('git', ['log', '-1', '--format=%s'], { encoding: 'utf8' }).trim();
  const filesChanged = execFileSync('git', ['show', '--name-only', '--format=', 'HEAD'], { encoding: 'utf8' })
    .split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const specsInTree = execFileSync('git', ['ls-files', 'specs/'], { encoding: 'utf8' })
    .split(/\r?\n/).map((s) => s.trim().replace(/^specs\//, '')).filter(Boolean);
  return { message, filesChanged, specsInTree };
}

test('HEAD 提交符合分级流程（feat 带 [spec N]+提案落盘；fix 带回归测试）', () => {
  const head = headCommit();
  // 非 feat/fix 提交（docs/chore/release 等）不判定
  if (!/^(feat|fix)(\(|:|\s)/i.test(head.message)) return;
  const v = guard(head);
  assert.deepEqual(v, [], `HEAD 提交违反分级流程:\n  ${v.join('\n  ')}`);
});
