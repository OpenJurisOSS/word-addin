# 14-word-addin 测试流程与 Sample 文本

项目路径: `E:\12-word_addin\14-word-addin`
适用版本: 2026-03-11 当前本地版本

## 1. 测试目标

本轮建议重点验证以下五类能力:

1. 基础启动与 Word 挂载是否正常
2. 选区同步、蓝色选区框、消息卡片等 UI 交互是否稳定
3. 本地原型引擎与真实模型切换是否正常
4. 引用跳转、Apply、Track Changes 等 Word 联动是否正常
5. 真实模型失败时是否能优雅回退到本地原型引擎

## 2. 启动步骤

第一个 PowerShell 窗口:

```powershell
cd E:\12-word_addin\14-word-addin
$env:PATH='C:\Program Files\nodejs;'+$env:PATH
& 'C:\Program Files\nodejs\npm.cmd' run dev
```

第二个 PowerShell 窗口:

```powershell
cd E:\12-word_addin\14-word-addin
$env:PATH='C:\Program Files\nodejs;'+$env:PATH
& 'C:\Program Files\nodejs\npm.cmd' run start:desktop
```

如果 Word 没有自动弹到前台:

```powershell
Start-Process WINWORD.EXE
```

然后在 Word 顶部 `Home` 页签中打开 `Counsel Flow`。

## 3. 推荐测试顺序

建议按这个顺序测，效率最高:

1. 启动与任务窗格加载
2. 首页与设置面板
3. 选区同步与蓝色选区框
4. 发送问题与消息卡片样式
5. 本地原型引擎回答流
6. 引用跳转
7. Improve writing / 单条 Apply
8. 批量建议与 Apply all
9. Track Changes 自动开启
10. 引擎切换与 live model 回退

## 4. 详细测试项

### A. 启动与加载

操作:
- 启动 `dev`
- 启动 `start:desktop`
- 打开 Word 任务窗格

预期:
- 插件能正常显示
- 没有空白页
- 顶部显示 `Counsel Flow`
- 右上角头像是 `YL`
- 首页显示 `Hello Yurong,`

### B. 设置面板与引擎卡片

操作:
- 点击右侧悬浮 `S`
- 查看 `Assistant engine`

预期:
- 能看到 3 张引擎卡片:
  - `Local Prototype`
  - `GPT-4o mini`
  - `GPT-4.1 mini`
- 能看到当前 `Provider / Model`
- 能看到 `API key` 状态
- 能切换 `Track changes when writing back`

### C. 选区同步

准备:
- 在 Word 中粘贴本文件第 6 节提供的 sample 文本

操作:
- 选中一段话
- 再换选另一段
- 再取消选区

预期:
- 插件在大约 1 秒内刷新蓝色选区框
- `xx words highlighted` 会更新
- 蓝框中的文本内容同步变化
- 点击蓝框右上角 `x` 后:
  - 插件蓝框消失
  - Word 里的文本选区也被取消

### D. Improve writing 按钮布局

操作:
- 先选中一段文字
- 查看蓝色选区框

预期:
- `Improve writing` 在蓝色框右上角
- 与 `xx words highlighted` 同一行
- 按钮尺寸较小，不单独占一行

### E. 发送问题后的用户消息卡片

操作:
- 选中一段文字
- 在输入框输入:

```text
What are the key liabilities for Fenix?
```

- 点击发送

预期:
- 用户消息是一个整体卡片，不是两个独立气泡
- 上半部分是蓝底选中文本
- 下半部分是白底问题文本

### F. 本地原型引擎回答流

前置:
- 在设置里选择 `Local Prototype`

操作 1:
- 选中“Surviving Provisions...”这段
- 输入:

```text
What are the key liabilities for Fenix?
```

预期:
- 返回 answer 类型结果
- 有多个 section
- 可能带有引用小标号

操作 2:
- 输入:

```text
Highlight potential financial liabilities for the seller.
```

预期:
- 返回带表格的 answer
- 有 `Risk Area / Maximum Exposure / Time Limit`

操作 3:
- 输入:

```text
Please update warranties reps and indemnities and covs to be more advantageous to fenix.
```

预期:
- 返回 edits 类型结果
- 建议数量逐步显示
- 能看到 `Expand all / Collapse all`
- 能看到 `Apply all / Dismiss all`

### G. 引用跳转

前置:
- Word 文档中必须包含第 6 节 sample 文本中的相关句子

操作:
- 在 answer 中点击引用小标号

预期:
- Word 跳转并选中对应文本
- 插件中的蓝框可能随之更新为当前选中的锚点文本

### H. 单条 edits 与 Apply

前置:
- 在 Word 中选中一段条款

操作:
- 点击蓝框里的 `Improve writing`
- 展开 suggestion
- 点击 `Apply`

预期:
- 如果是单条建议且有选区，优先替换当前选区
- 插件显示应用成功提示
- Word 文本被写回

### I. 批量 edits 与 Apply all

操作:
- 输入:

```text
Please update warranties reps and indemnities and covs to be more advantageous to fenix.
```

- 等建议出现后点击 `Apply all`

预期:
- 批量内容被写回 Word
- 当前原型可能以 bundle 形式写到文末或按原型逻辑写回
- 不要求做到精准段落级定位，但不能报错

### J. Track Changes 自动开启

操作:
- 在 Word 中先手动确认 `Track Changes` 是关闭状态
- 再执行一次 `Apply` 或 `Apply all`

预期:
- Word 自动开启 Track Changes
- 修改显示为修订痕迹
- 写回完成后 Track Changes 仍保持开启

### K. 真实模型切换

操作:
- 在设置中切到 `GPT-4o mini`
- 再发一个问题
- 然后切到 `GPT-4.1 mini`
- 再发一个问题

预期:
- 设置面板中的 `Provider / Model` 更新
- 如果 OpenAI 调用成功:
  - 返回 `rawMode = llm` 风格结果
  - 回答内容与本地原型相比更自由
- 如果 OpenAI 调用失败:
  - 仍返回结果
  - 出现 warning，提示回退到本地原型引擎

说明:
- 你这台机器当前曾出现过 `429`，所以 live model 很可能会触发回退。
- 这是当前应重点验证的错误恢复场景之一。

### L. 浏览器 sandbox 模式

操作:
- 浏览器访问 `https://localhost:3010/taskpane.html`
- 在设置里用 `Browser sandbox` 区域编辑 mock document / selection

预期:
- 不打开 Word 也能调主界面
- 但引用跳转不会真的跳 Word，只会提示

## 5. 建议记录方式

建议你每测完一项就记录:

- 是否通过: `Pass / Fail`
- 实际现象
- 是否稳定复现
- 截图或录屏编号

可用下面格式:

```text
[A] 启动与加载 - Pass
现象: Word 成功打开，任务窗格正常显示。

[G] 引用跳转 - Fail
现象: 点击引用后没有跳转，提示 could not find referenced text。
复现率: 100%
```

## 6. Sample 文本 1: 推荐主测试文档

把下面整段直接粘进 Word 新文档，优先用它做大部分测试。

```text
Transaction Agreement

Surviving Provisions means Clauses 1 (Definitions and Interpretation), 4 (Conditions), 16 (Announcements), 17 (Confidentiality), 18 (Fees, Costs and Expenses), 19 (Entire Agreement), 21 (Variations), 22 (Waivers and Remedies), and 31 (Governing Law and Jurisdiction).

Without prejudice to Clause 4.19, in the event that, during the Interim Period, there is an Equity Shortfall in excess of $1,000,000,000 and such Equity Shortfall is not cured within 40 Business Days of the expiry of the Investor Cure Period, Seller may serve notice on the Investor terminating this Agreement.

To the knowledge of the Seller Entities, all Disclosed Information is in all material respects true and accurate as at the date of this Agreement.

To the knowledge of the Seller Entities, all Disclosed Information is in all material respects true, accurate and not misleading as at the date of this Agreement.

Nothing in this Schedule 6 shall have the effect of limiting or restricting any liability of a Seller Entity or Fenix in respect of a Relevant Claim arising as a result of fraud.

each of the Business Warranties shall be deemed repeated on Completion by reference to the facts and circumstances then existing.

the Tax Liability arises or is increased as a result of any change in the rates of Tax.

Tax Claims within 7 years may be notified to the Seller.

Applicable Law means any law, regulation, rule, code, ordinance, judgment, order or decree.

De minimis threshold means the minimum amount for an individual claim to be counted toward recovery.

Basket threshold means the aggregate threshold that must be exceeded before Claims become recoverable.

Maximum aggregate liability for Claims shall not exceed the agreed cap under Schedule 6.

Maximum aggregate liability for all Relevant Claims shall not exceed the Cash Consideration.

Time limits for Warranty Claims shall be 24 months, and all other Relevant Claims may be brought within 18 months.

Other Relevant Claims shall exclude any matter fully covered by W&I Insurance.

W&I Insurance shall be the primary recourse for covered non-fraud Warranty Claims.

No member of the Fenix Group has breached Anti-Bribery Laws.

No member of the Fenix Group has breached Sanctions or Anti-Money Laundering Laws.

The Fenix Group has complied with all Data Protection Laws.

No Open Source Software has been used in a manner requiring source disclosure.

The Fenix Group has not suffered any cyber incident.

All consultants have at all times been properly classified.

No Fenix Company has contravened any Applicable Law.

There are no disputes with any customer or supplier.

There are no employment claims or disputes.
```

## 7. Sample 文本 2: 短文本快速测试

这个适合快速测 `Improve writing` 和单条 Apply。

```text
Without prejudice to Clause 4.19, in the event that, during the Interim Period, there is an Equity Shortfall in excess of $1,000,000,000 and such Equity Shortfall is not cured within 40 Business Days of the expiry of the Investor Cure Period, Seller may serve notice on the Investor terminating this Agreement.
```

## 8. Sample 文本 3: 引用跳转专项测试

这个适合只测 citations。

```text
Surviving Provisions means Clauses 1 (Definitions and Interpretation), 4 (Conditions), 16 (Announcements), 17 (Confidentiality), 18 (Fees, Costs and Expenses), 19 (Entire Agreement), 21 (Variations), 22 (Waivers and Remedies), and 31 (Governing Law and Jurisdiction).

To the knowledge of the Seller Entities, all Disclosed Information is in all material respects true and accurate as at the date of this Agreement.

Nothing in this Schedule 6 shall have the effect of limiting or restricting any liability of a Seller Entity or Fenix in respect of a Relevant Claim arising as a result of fraud.

De minimis threshold means the minimum amount for an individual claim to be counted toward recovery.

Basket threshold means the aggregate threshold that must be exceeded before Claims become recoverable.

Maximum aggregate liability for Claims shall not exceed the agreed cap under Schedule 6.

Maximum aggregate liability for all Relevant Claims shall not exceed the Cash Consideration.

Time limits for Warranty Claims shall be 24 months, and all other Relevant Claims may be brought within 18 months.

Other Relevant Claims shall exclude any matter fully covered by W&I Insurance.

W&I Insurance shall be the primary recourse for covered non-fraud Warranty Claims.
```

## 9. 建议测试 Prompt

下面这些 prompt 建议都测一次。

### Answer 类

```text
What are the key liabilities for Fenix?
```

```text
Highlight potential financial liabilities for the seller.
```

```text
Summarize the key obligations in the selected clause.
```

### Edits 类

```text
Improve the highlighted text while keeping the legal meaning intact.
```

```text
Please implement the changes.
```

```text
Please update warranties reps and indemnities and covs to be more advantageous to fenix.
```

### 回退与异常类

```text
Review this selection and propose a cleaner seller-friendly draft.
```

## 10. 最终建议

如果时间有限，最少先测这 6 项:

1. 选区同步
2. 蓝色选区框 `x` 是否真的取消 Word 选区
3. 用户消息是否为单一卡片
4. 引用跳转
5. Apply 后是否自动开启 Track Changes
6. 切到 `GPT-4o mini` 后是否能正常 live 返回，或是否稳定回退

