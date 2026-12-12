# CHANGELOG

版本号规则：`主.次.修订`。修改后必须提升 `@version`，否则篡改猴不会拉取更新。

## v3.2.0

**BC+ 在 R134 上点了没反应 —— 修复并入主包。** 之前几版把它拆成独立的 `bcplus-slot-click.user.js` 1.0.x，版本线分叉了；现在合并回来，只保留 `主.次.修订` 一条线，装一个脚本就够。

### 问题

R134 把 Information Sheet 从画布改写成 DOM：

```js
function InformationSheetClick() {}                                               // 空函数，没有调用点
function InformationSheetUnload() { ElementRemove(InformationSheetIDs.screen); }   // 只撤 DOM，不切屏幕
function InformationSheetExit()   { CommonSetScreen(...); }                        // 切屏幕是这一个
```

于是「画在画布上、用 `MouseIn()` 判命中」的插件全部看得见、点不动（BC+ 的图标就是这类）。

### 做法（窄区转发）

- BC+ 的按钮格子来自它自己的 `gui.js buttonSlot()`：候选 `[1815, 1700, 1585, 1470, 1355] × (y=685, 90×90)`；BCX 占 1815（BC+ 主动让开），LSCG「Littlish Club」占 1700、ABCL 占 1590。部分版本/环境还会用更低的 `y=765 / 800` 那一行。
- 因此只接管 `x = 1355~1905, y = 685~890`（五个候选 x 槽 + 三行全包），并且要求：信息表 DOM 确实存在、点击目标不是画布本体、不是 `input/textarea/select/[contenteditable]`。
- 补发时按 BC 的 `GamePointerMove` 原式换算坐标并写回 `MouseX / MouseY`，再调用页面上的 `InformationSheetClick()`，插件挂在上面的 hook 照常执行。
- **BCX 的 `x=1050`（Rules 勾选框）、`x=1235`（自身勾选）、`x=1370`（最小权限）、`x=1815,y=305`（角色页按钮）一个事件都不碰。**

### 为什么不能全屏转发（v3.0.0 的教训，写死在这里避免再犯）

判断「信息表是否打开」必须看 DOM，**不能看屏幕名**。BCX 打开自家子界面时调用 `unloadInfoSheet()` → `InformationSheetUnload()`：DOM 撤掉、屏幕名仍是 `"InformationSheet"`、画布重新暴露，BC 原生通路

```
canvas click → GameClick → CommonClick → CurrentScreenFunctions.Click → InformationSheetClick
```

照常工作。此时再补发一次 `InformationSheetClick`，同一次点击就会被算两次：规则勾选框勾上又取消（表现为「无法启用 / 禁用」）、Authority 权限页开了又关（表现为「点不开」）。

### 其他

- 注入方式改为 `@inject-into page`，并用 `unsafeWindow` 兜底；诊断接口 `BCPlusSlotClick` 同时挂在 `unsafeWindow / window / document` 三处，沙箱环境下控制台也不会报「未定义」。
- 转发后自检：点击已送到 BC+ 但 700ms 后信息表仍未关闭 → 控制台提示「BC+ 自己准入判断挡下了」（手被绑 / 无对方 BC+ 数据权限 / 正处于 BCX 子界面），与坐标问题区分开。
- 诊断：`BCPlusSlotClick.log()` 最近 20 次点击、`.diag()` 环境、`.shift(dx,dy)` 平移、`.region({x,y,w,h})` 改范围、`.reset()` 复位。
- 仓库里不再保留独立的 `bcplus-slot-click.user.js`（已删除）；应急排查用 `docs/bcplus-console-test.js`。
- 判定表 9 用例在合并后的主包上重新跑过，全过。

## v3.1.0

**回退 v3.0.0 的全屏点击转发层。** 我上一版判断错了范围：BCX 在 R134 上本来就不需要它。

- **v3.0.0 为什么把 BCX 打挂**：BC R134 里 `InformationSheetUnload()` 只做 `ElementRemove(InformationSheetIDs.screen)`（撤 DOM），**不切屏幕**；切屏幕的是 `InformationSheetExit()`。BCX 打开自己的子界面时调的正是 `unloadInfoSheet()` → `InformationSheetUnload()`，于是 DOM 撤掉了、屏幕名却还是 `"InformationSheet"`，画布重新暴露，BC 原生通路
  `canvas click → GameClick → CommonClick → CurrentScreenFunctions.Click → InformationSheetClick` 正常工作。
  而 v3.0.0 是按「屏幕名是 InformationSheet」判断的，同一次点击又补发了一次 `InformationSheetClick` ⇒ **一次点击被算两次**：规则勾选框勾上又取消（表现为「无法启用 / 禁用」），Authority 权限页开了又关（表现为「点不开」）。
- **v3.1.0 的补充包**：删除 `bc-infosheet-canvas-bridge.user.js` 与内置转发层，逻辑回到 v2.2.0，只保留规则补充功能。已装 v3.0.0 的会被自动更新覆盖（版本号单调递增，不会出现降级卡住）。
- **BC+ 的点击问题单独修**：当时新增了独立脚本 `bcplus-slot-click.user.js`（v1.0.0），只接管 BC+ 那一个按钮格子 —— **该文件已在 v3.2.0 合并进主包后删除**。

## v3.1.0 · 附带（历史）：独立脚本 bcplus-slot-click.user.js v1.0.0

- BC+ 的按钮格子由 `gui.js buttonSlot()` 决定：候选 `[1815, 1700, 1585, 1470, 1355] × (y=685, 90×90)`，BCX 占了 1815（BC+ 主动让开），LSCG「Littlish Club」占 1700、ABCL 占 1590。
- 补丁只在这一行（默认 `x=1355..1790, y=685..775`）转发点击，并且要求信息表 DOM 真的存在、目标不是画布本体、不是输入控件。
- 其他区域（含 BCX 的 Rules 勾选框 `x=1050`、Authority `x=1370` / `x=1815,y=305`）**一个事件都不碰**，所以 BCX / LSCG / ECHS 保持原样。
- 坐标仍是 BC 的 `GamePointerMove` 原式；`BCPlusSlotClick.shift(dx, dy)` 可整体平移，`region()` 可改范围，`log()` / `diag()` 排错。
- 判定表 13 个用例全过（含 BCX 四个界面坐标、画布本体、输入框、区域边界、平移、信息表关闭态、悬停同步）。

## v2.2.0

**适配 BC R134 与 BCX 1.1.25**。R134 把 ChatRoom / FriendList 换目录、把聊天室管理界面整个改成 DOM，但本包依赖的函数与协议没变，所以主要是复核 + 补两个真实缺口。

- **补全 `@match` 镜像**（真实 bug）：官方入口页会把人分流到 `bondageprojects.elementfx.com` / `bondageeurope.com` / `bondage-europe.com` / `bondage-asia.com` / `bondage-club.com`，之前只写了 elementfx 与 bondage-club.com，**从欧洲/亚洲镜像进游戏时脚本根本不会加载**。现在全部覆盖。
- **好友遮罩适配 R134 新结构**：R134 把名字/编号包进 `span.friend-list-search-cell`，格内还有隐藏排序节点。之前直接改整格 `textContent` 会把它们抹掉；现在只改那个 span，R134 的排序与房间搜索不受影响（遮罩/还原都改了）。
- **面板副标题显示实际游戏版本**：`BCX Supplement v2.2.0 · Bondage Club R134 · BCX 1.1.25 · …`，新增内部常量 `BC_VERSION` 便于以后改。
- **复核结论**（无头 Chrome + CDP 直连真实 R134 页面，2026-11-21）：6/6 hook 挂载成功；表情拦截、好友遮罩/还原、蜂鸣过滤、`AccountLovership.Propose` / `AccountOwnership.Accept` / `Release` 拦截、`ChatRoomAdmin.Promote` 拦截而 `Kick` 放行、部分听力、听力白名单、`/bcxfix` 注册、偏好设置入口注册，全部通过。
- **BCX 1.1.25 现状**：`alt_hide_friends` 仍在找 `button.fl-online-friends-content`，`speech_partial_hearing` 仍在 hook 已经不存在的 `SpeechGarble`，这两条依旧无效；`alt_room_admin_limit` 已被 BCX 自己修好（改成 hook `ChatAdminLoad`）。同时装两个时请把 BCX 那几条关掉。
- 文档：中英文 README 各加「R134 复核结果」表（文件重排 / 管理界面 DOM 化 / 好友行结构 / 语音 / 表情 / 扩展接口 / 发送队列逐项说明）、镜像覆盖说明、R134 好友搜索自测项。

## v2.1.0

**中英双语界面**，默认英文，面板右上角一键切换。

- **默认英文**：新增配置键 `uiLang`（默认 `"en"`）。面板标题、副标题、分类标签、规则名与说明、参数提示、底部按钮、`hook n/n` 徽标、悬浮按钮 tooltip、偏好设置入口名、`/bcxfix` 状态与 `/bcxfix emote` 自检，全部跟随语言。
- **切换按钮**：面板标题栏右上角 `🌐 中文` / `🌐 EN`。切换后立即原地重建面板，**保留当前分类标签与滚动位置**（在「关系控制」里切换不会跳回「全部」），并写入 `localStorage` 下次生效。
- **命令切换**：`/bcxfix lang en|zh`；`/bcxfix reset` 只重置规则，不动语言（语言算界面偏好）。
- **数据层**：`RULES` 里每条规则/字段补齐 `descEn` / `hintEn`，两条「本补充包新增」的规则加 `bcxEn`；面板外框文案集中在 `L10N.zh` / `L10N.en`，用 `t()` / `L()` / `nameOf()` / `pick()` 取值，缺英文自动回退中文。
- 修复：页脚「设置会自动保存」的词条漏写，会直接显示键名 `autosave`。
- 文档：中英文 README 各加「界面语言」「双语怎么实现」章节，`uiLang` 键名，界面语言自测项；两张界面截图（`docs/ui-panel-en.png` 英文 / `docs/ui-panel-zh.png` 中文）。

## v2.0.0

**可视化设置面板**，参照原版 BCX 的「规则列表」形态：每条规则一张卡片，可以单独开关，参数就在卡片里改。

- **三个入口，同一套面板**：
  - 偏好设置 → 扩展 → 「BCX 补充包 / Supplement」（走 BC 官方的 `PreferenceRegisterExtensionSetting`，BCX 原版也挂在这里）；
  - 屏幕右侧的 `BCX` 悬浮按钮（`uiFloatingButton`，默认开，可关）；
  - 聊天框 `/bcxfix ui`，或控制台 `BCXSupplement.openSettings()`。
- **面板结构**：顶部 7 个分类标签（全部 / 好友与视觉 / 听力 / 关系控制 / 房间管理 / 表情消息 / 通用），标签上带「已开启/总数」；每张卡片含勾选框、中文名、右侧对应 BCX 原规则 ID、说明、`hook n/n` 生效徽标；底部「全部开启 / 全部关闭 / 恢复默认」+ 总体 `hook 6/6 生效`；`Esc`、`×`、点遮罩都能关。
- **参数进卡片**：白名单成员编号、可懂词表、公告文本与冷却、监控分组、`emoteKeepInputText`、`emoteBlockAtProtocol` 全部可视化编辑，勾选/改动即时写 localStorage 并生效，没有「保存」按钮。
- **规则改为单一数据源**：新增 `RULES`（规则 + 字段）与 `RULE_GROUPS`（分类）两张表，面板、`/bcxfix` 状态、`on|off` 键名、批量开关全部由它们生成。以后加规则只改表，界面自动出现。
- 关掉「失明时隐藏在线好友」时，已遮罩的好友行会立即还原（新增 `unmaskFriendList()`，名字从 `Player.FriendNames` / 缓存取）。为此 `maskFriendList()` 现在也会记住原始名字。
- 拦截公告文本框留空 = 只在本地拦截、不向房间播报（之前空值会发出去一条只有 `*` 的消息）。
- 新增 `uiFloatingButton`（默认 `true`）配置键。
- 面板与悬浮按钮可被 `BCXSupplement.openSettings()` / `closeSettings()` 操作；`BCXSupplement.maskFriendList` / `unmaskFriendList` 也一并暴露，便于排查。
- 修复：`document-start` 早期注入时 `document.body` / `head` 还没就绪，悬浮按钮与样式会静默不创建；现在带延迟重试。
- 修复：从偏好设置里按 BC 的返回键离开时，会被 `PreferenceSubscreenExtensionsClear()` 又拉回扩展列表；`closeSettings(fromGame)` 现在区分「自己点 ×」和「BC 自己收起」。
- 文档：中英文 README 各加「设置面板」章节、`uiFloatingButton` 键名、7 条界面自测项。

## v1.2.3

- **默认监控分组加入 `ItemHood`**：`emoteBlockGroups` 默认值从 `["ItemHead"]` 改为 `["ItemHead","ItemHood"]`。BC 里很多「面具/头罩」其实挂在 Hood 栏（`ItemHood`），只认 `ItemHead` 会漏判，表现就是规则完全没反应。
  - 配置迁移：只在「存的是旧的 `["ItemHead"]`」时自动升级；用户自己改过的列表不动（新增 `configVersion` 字段）。
- `/bcxfix emote` 增加一行「身上头部相关分组」，列出当前穿着里所有 head/hood/mask/blind/face 类分组及物品名，并标注是否已监控——直接告诉你该 `/bcxfix group` 哪个。
- 新增控制台入口 `BCXSupplement.diag()`：效果等同 `/bcxfix emote`，但可以直接在开发者控制台调用（`/bcxfix` 是游戏内聊天指令，敲进控制台会被当成正则，报 `Invalid regular expression`）。
- `/bcxfix emote` 现在同时把结果打进控制台，方便复制。

## v1.2.2

- **修复**：「头部有物品时禁止发送表情消息」在部分情况下完全没反应（不拦截、控制台也不报错），两处根因：
  - **跨家族物品判不出来**：判定只走了 `InventoryGet`，它内部还要求 `Group.Family === Player.AssetFamily`（`Scripts/Inventory.js:681`），中立/跨家族头饰会被判成「没戴」。现在取不到时退回直接扫描 `Player.Appearance`，不再比对家族。
  - **脚本启动时序**：`waitForSdk()` 原在文件靠前处调用，`bcModSdk` 已存在时 `boot()` 会同步执行，此时后面 `let` 声明的状态还在 TDZ，hook 一被触发就 `ReferenceError`，整个脚本不加载。现移到文件末尾，所有状态初始化后再启动。
- 新增 `/bcxfix emote` 自检：开关、监控分组、hook 状态、每个分组的物品、当前判定、已拦截次数。
- 新增 `emoteBlockGroups`（默认 `["ItemHead"]`）与 `/bcxfix group <分组>`：Head 栏以外的分组（如 `ItemHood`）也可纳入判定。
- 新增 `emoteBlockAtProtocol`（默认关）：协议层兜底，应对绕过 `ChatRoomSendEmote` 直接发消息的聊天增强 mod；已排除 WheelFortune 自带旁白与自身公告。
- 拦截时控制台会打印 `[BCX-Supplement] 已拦截表情消息（…）`，便于确认规则是否触发。
- 文档：中文/英文 README 各加一节「规则不生效怎么查」。

## v1.2.1

- 发布到 GitHub（`mrc0580/bcx-supplement`），启用 GitHub Pages 作为安装与更新源。
- 保留原 `@namespace`（`bcx-supplement.local`），这样从 URL 安装时会**覆盖已有的旧脚本**，而不是变成两份。
- 安装页：<https://mrc0580.github.io/bcx-supplement/>
- 文档：新增英文版 `README.en.md`，与 `README.md` 并存并需同步更新；安装页加入中英文切换入口。（仅文档，未改脚本，`@version` 不变。）

## v1.2.0

- **修正**：自定义规则改为拦截「表情消息」而不是「表情图标」。
  - 改为 hook `ChatRoomSendEmote`（`ChatRoom.js:3500`），覆盖 `*文字`、`50%*文字`、`/me`、`/attempt`、`/action`、Mu 风格 `:文字` 全部写法。
  - 移除 v1.1.0 中针对 `DialogSelfMenuMapping.Expression._ClickButton`、`DialogFacialExpressionsLoad`、`CharacterSetFacialExpression` 的三个 hook——那三个拦的是脸上的 facial expression，与「发消息」无关。
  - 被拦下时把原文回填到输入框（`emoteKeepInputText`，默认开）。
- **配置键重命名**，旧值自动迁移：`forbidEmotionWhileHeadOccupied` → `forbidEmoteWhileHeadOccupied`，`emotionNotice*` → `emoteNotice*`。
- 新增 `@updateURL` / `@downloadURL`，可由篡改猴自动更新。

## v1.1.0

- 新增自定义规则：头部栏（`ItemHead`）有物品时禁止发送表情（当时实现为拦截表情图标，已在 v1.2.0 修正）。

## v1.0.0

- 首版。补回 BCX 1.1.22 在 BC R133 上失效的规则：
  - Hide online friends if blind（`alt_hide_friends`）
  - Partial hearing / Hearing whitelist（`speech_partial_hearing` / `alt_hearing_whitelist`）
  - 5 条关系规则（`rc_*`）
  - Limit bound admin power（`alt_room_admin_limit`）
