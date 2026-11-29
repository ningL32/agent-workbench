# Spec 001 — 变更分级工作流（SDD 规范化落地）

## 目标（Why）
让此后所有 bug 修复与新功能在「决策显式化、回归可锁定」的约束下进行；同时不拖慢小变更的节奏——分级、最小必填、有守卫、有豁免。

## 范围（What）
### 做什么
- 变更分级 L0~L3 与判定标准（specs/README.md 章程）
- L1：fix 提交必须含回归测试改动（先红后绿）
- L2/L3：feat 提交信息带 `[spec NNN]` 且 `specs/NNN-*/proposal.md` 先行落盘；L3 另含实施设计节并经业主批准
- 显式豁免通道：`skip-spec:` / `skip-test:` 前缀（豁免即公开留痕）
- spec-process 守卫：CI 硬门禁，只查 HEAD 提交（test/spec-process.test.js）

### 不做什么（本期明确排除）
- 不引入 OpenSpec / Spec-Kit / BMAD 等外部框架（specs/ + Markdown + node:test 足够，书 3.5 对单人/小团队的建议）
- 不新增 GitHub Actions 工作流（守卫并入现有 node --test 门禁）
- 不追溯历史提交（守卫只查 HEAD；存量不收编，动到再补）
- 不要求 L2 携带实施设计节（design 归承接团队/后续迭代；本仓库 L3 才强制）
- 不做四层度量指标体系（只盯一个指标：bug 修复是否都带回归测试）

### 技术约束
- 零第三方依赖（守卫用 node:test + 子进程 git）
- 守卫只读（git log/show/ls-files），绝不写 Git 状态
- 分级表以 specs/README.md 为唯一事实源，AGENTS.md 只放摘要与指针

### 实施设计
- 纯函数核心 `guard({ message, filesChanged, specsInTree })` → 违规数组（可注入验证：违规输入必报、合规输入必过）
- 真实用例读 HEAD（git log -1 / show --name-only / ls-files specs/），非 feat/fix 提交跳过
- 提交顺序：A=docs(specs) 章程+模板+本提案（守卫对 docs 不判定）；B=feat(workflow) [spec 001] 守卫+版本纪律（HEAD=B 时守卫对本提交做真实判定=端到端验收）

## 验收（Done）
1. feat 提交缺 `[spec N]` 标记、或 specs/NNN proposal 未落盘 → 守卫报违规（注入验证）
2. fix 提交不含测试文件改动 → 守卫报违规并提示先红后绿纪律（注入验证）
3. `skip-spec:` / `skip-test:` / `docs:` 等前缀 → 守卫不拦（零误报）
4. HEAD=本 feat 提交时全量套件绿（守卫对本提交的真实判定通过）
5. AGENTS.md 含流程摘要与指向 specs/README.md 的指针（AI 会话必读必守）
