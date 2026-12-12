# BCX 失效规则补充包（BC R133 / R134）

[English](README.en.md) | **中文**

BCX（Bondage Club Extended）1.1.22 里有几条规则挂的 hook 在 BC R133 上已经没有被调用，勾选后完全没有效果；截至 **BCX 1.1.25 + BC R134**，这几条（`alt_hide_friends`、`speech_partial_hearing`、`alt_hearing_whitelist`）**依然没修**。这个补充包用 `bcModSdk` 重新实现了这些规则的核心行为，**不改 BCX 本体**，可以随时单独关掉。另外还带一条 BCX 没有的自定义规则：**头部栏有物品时禁止发送表情消息**（聊天里以 `*` 开头的那条 Emote 消息，不是脸上的表情图标）。

- 主文件：`bcx-supplement.user.js`
- 适用：BC R128 及以上（好友列表改版之后）；**R133 与 R134 都逐个 hook 目标核对过**
- 配套 BCX：1.1.22 ~ **1.1.25**
- 当前版本：**v3.1.0**（变更记录见 [CHANGELOG.md](CHANGELOG.md)）。v3.0 曾内置全屏点击转发，会与 BCX 原生点击重复触发，**v3.1 已回退**
- **v2.0 起自带设置面板**：每条规则一张卡片，可单独开关，带参数编辑与 hook 状态提示。入口在「偏好设置 → 扩展」、屏幕右侧悬浮按钮，或聊天框 `/bcxfix ui`
- **v2.1 起界面中英双语**：面板默认英文，右上角 `🌐` 按钮一键切换中文/英文，选择会记住
- BC+ 的按钮点击问题**不在本脚本内**：见第九节，用独立的 `bcplus-slot-click.user.js`

## 安装（一键）

装好 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/) 后，打开安装页点按钮，扩展会直接弹出安装窗口：

- 安装页：<https://mrc0580.github.io/bcx-supplement/>
- 直接装脚本：<https://mrc0580.github.io/bcx-supplement/bcx-supplement.user.js>

脚本里已经写死 `@updateURL` / `@downloadURL`，装的就是「会自己更新的版本」：

- 篡改猴默认每 24 小时检查一次，也可以在扩展面板里点「检查用户脚本更新」立刻拉取；
- 检查时只比对脚本头部的 `@version`，**版本号变大才会更新**，所以每次改动都必须提升 `@version`；
- 更新后刷新游戏页面即生效，不用重新粘贴代码。

### 为什么用 github.io 而不是 raw.githubusercontent.com

本机实测：`raw.githubusercontent.com` 在中国大陆**无法解析**（`curl` 立即失败，`nslookup` 查不到记录），所以 raw 链接既装不上、也检查不了更新。`https://mrc0580.github.io/...` 走的是 GitHub Pages 的 CDN，实测可访问，而且**每次 push 后自动重新构建**，不存在长缓存问题。

备用源（内容一致，任选其一装，但装完要同步改头部 `@updateURL` / `@downloadURL`，否则更新检查仍指向原地址）：

| 源 | 地址 | 特点 |
|---|---|---|
| GitHub Pages（默认） | `https://mrc0580.github.io/bcx-supplement/bcx-supplement.user.js` | 每次 push 即更新 |
| jsDelivr | `https://fastly.jsdelivr.net/gh/mrc0580/bcx-supplement@main/bcx-supplement.user.js` | 稳，但分支引用有约 12 小时缓存 |
| gh-proxy | `https://gh-proxy.com/https://raw.githubusercontent.com/mrc0580/bcx-supplement/main/bcx-supplement.user.js` | 第三方代理，长期可用性不保证 |

---

## 一、覆盖的规则

| BCX 规则 | 规则 ID | 失效原因（R133 / R134 相同） | 本补充包的实现 |
|---|---|---|---|
| Hide online friends if blind | `alt_hide_friends` | 依赖 `button.fl-online-friends-content`，R128 改成「•••」菜单后该按钮不存在 | hook `FriendListLoadFriendList` 直接改表格单元格；hook `FriendListGetAvailableActions` 过滤掉 `beep` 动作 |
| Partial hearing | `speech_partial_hearing` | hook 的 `SpeechGarble` 已 0 调用点（改用 `SpeechTransformProcess`） | hook `SpeechTransformProcess`，按词重建模糊文本 |
| Hearing whitelist | `alt_hearing_whitelist` | 同上 | 白名单成员在纯失聪场景下直接返回原文 |
| Forbid getting new lovers | `rc_lover_new` | `ChatRoomLovershipOptionIs` 0 调用点 | hook `ServerSend`，拦 `AccountLovership` 的 `Propose` / `Accept` |
| Forbid breaking up with lovers | `rc_lover_leave` | 菜单层失效 | hook `ServerSend`，拦 `AccountLovership` 的 `Break` |
| Forbid taking new submissives | `rc_sub_new` | `ChatRoomOwnershipOptionIs` 0 调用点 | hook `ServerSend`，拦 `AccountOwnership` 的 `Propose`（试用转正放行） |
| Forbid disowning submissives | `rc_sub_leave` | `ChatRoomIsOwnedByPlayer` 0 调用点 | hook `ServerSend`，拦 `AccountOwnership` 的 `Release` |
| Forbid club owner changes | `rc_club_owner` | `ChatRoomOwnershipOptionIs` 0 调用点（管理界面的 hook 仍有效） | hook `ServerSend`，拦 `Accept`（无主时）与离开主人的 `Break` |
| Limit bound admin power | `alt_room_admin_limit` | `ChatRoomAdminAction` 0 调用点 | hook `ServerSend`，束缚时拦掉除 `Kick` / `Ban` 之外的 `ChatRoomAdmin` 动作 |
| **头部有物品时禁止发送表情消息**（本包新增，BCX 没有这条） | `forbid_emote_in_mask` | — | hook `ChatRoomSendEmote`——`*文字`、`/me`、`/action`、`/attempt`、Mu 风格 `:文字` 全部收敛到这，拦下后向房间发一条公告；另有可选的 `ServerSend` 协议层兜底 |

### R134 复核结果（2026-11-21）

BC R134 做了几处**大改**，逐项确认过对本包的影响：

| R134 改动 | 具体表现 | 对本包的影响 |
|---|---|---|
| 文件结构重排 | `ChatRoom.js` → `Screens/Online/ChatRoom/`，`FriendList.js` → `Screens/Character/FriendList/`，`Commands.js` 移出 `Scripts/` | 无。仍是普通 `<script>` 全局函数，`bcModSdk` 按函数名 hook，位置变了不影响 |
| 聊天室管理界面整体 DOM 化 | 原 `ChatAdminRun`（画布绘制）没了，新文件 `Screens/Online/ChatAdmin/ChatAdmin.js`，BCX 也被迫把 hook 从 `ChatAdminRun` 改成 `ChatAdminLoad` | 无。本包本来就在 `ServerSend` 拦 `ChatRoomAdmin` 协议，不依赖界面函数 |
| 好友列表行内部结构 | 名字/编号外面多套了一层 `span.friend-list-search-cell`，格内还有隐藏排序节点 | **已适配**：v2.2.0 只改这个 span，不再抹掉整格 `textContent`，R134 的排序与房间搜索不受影响 |
| 关系 / 管理协议 | `AccountOwnership`、`AccountLovership` 的 `Propose/Accept/Release/Break`，`ChatRoomAdmin` 的 `Kick/Ban/Update` 全部原样 | 无 |
| 语音处理 | `SpeechTransformProcess(C, text, effects, ignoreOOC)` 未变，接收方效果仍是 `["deafen"]`；R134 新增「失聪时耳语也模糊」走的还是这一支 | 无（部分听力/白名单对耳语同样生效） |
| 表情消息 | `ChatRoomSendEmote(msg)` 仍是唯一收敛点（R134 `ChatRoom.js:3581`），开头多了 BC 自带的 `ChatRoomOwnerPresenceRule("BlockEmote")` | 无 |
| 扩展设置接口 | `PreferenceRegisterExtensionSetting` 契约不变；`PreferenceSubscreenExtensionsExit` 变成 `async` 且会无条件调 `exit()` | 无（本包一直提供 `exit`/`unload`） |
| 服务器发送 | `ServerSend` 改成限速队列 | 无（拦截发生在入队之前） |

**实测**（无头 Chrome + CDP，直连真实 R134 页面，2026-11-21）：6/6 hook 挂载成功；表情拦截、好友遮罩/还原、蜂鸣过滤、`AccountLovership.Propose`/`AccountOwnership.Accept`/`Release` 拦截、`ChatRoomAdmin.Promote` 拦截而 `Kick` 放行、部分听力、听力白名单、`/bcxfix` 注册、偏好设置入口注册，全部通过。

> 注：本包**不修改** BCX，BCX 自己那三条规则依旧是坏的（`alt_hide_friends` 还在找 `button.fl-online-friends-content`，`speech_partial_hearing` 还在 hook 已经不存在的 `SpeechGarble`）。所以两个一起装时，请把 BCX 那三条**关掉**、只开本包，避免互相打架。

未包含：`block_entering_rooms` 的「房间已被屏蔽」提示。该规则的**拦截本身仍然有效**（走 `ChatSearchJoin`），失效的只是搜索结果里的那条 tooltip，属于纯装饰。

---

## 二、安装

### 方式 A：从本仓库安装（推荐，可自动更新）

1. 装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 打开上面的 raw 链接，扩展自动弹安装页，点「安装」。
3. 刷新游戏页面。控制台应出现：

```
[BCX-Supplement] ✓ hooked FriendListLoadFriendList  (alt_hide_friends)
[BCX-Supplement] ✓ hooked FriendListGetAvailableActions  (alt_hide_friends)
[BCX-Supplement] ✓ hooked SpeechTransformProcess  (speech_partial_hearing + alt_hearing_whitelist)
[BCX-Supplement] ✓ hooked ServerSend  (rc_* / alt_room_admin_limit)
[BCX-Supplement] ✓ hooked ChatRoomSendEmote  (forbid_emote_in_mask（新增）)
[BCX-Supplement] 已加载 v2.2.0：6/6 个 hook 生效
```

脚本头部已经写好 `@match`，覆盖官方入口页（<https://www.bondageprojects.com/club_game/>）会跳转的全部镜像：`bondageprojects.elementfx.com`、`bondageeurope.com`、`bondage-europe.com`、`bondage-asia.com`、`bondage-club.com`（含 `www.` 前缀）。**v2.2.0 才补全欧洲/亚洲镜像**——之前只写了 elementfx 和 bondage-club.com，用欧洲镜像进游戏时脚本根本不会加载。

### 方式 B：手动粘贴（只适合临时调试）

扩展面板 →「添加新脚本」→ 把 `bcx-supplement.user.js` 全文粘进去保存。这样装的脚本**不会**跟着仓库更新（除非你把 `@updateURL` 一起粘进去），改完记得换回方式 A。

### 方式 C：FUSAM 本地开发模式

FUSAM 支持用 URL 参数加载本地脚本（见官方文档「Developing an Addon for FUSAM」）：

1. 在脚本所在目录起一个静态服务，例如 `python -m http.server 8000`。
2. 打开 `https://www.bondageprojects.elementfx.com/R134/BondageClub/?fusam=http://localhost:8000/bcx-supplement.user.js&fusamType=eval`
3. FUSAM 里会出现一条「Local Development」的 addon，开关它即可。

### 方式 D：临时试一下（刷新失效）

控制台粘贴整个文件内容回车即可，和方式 A 等价，只是每次刷新要重来。

> 脚本只往 `bcModSdk` 注册一个名为 `BCXSupplement` 的 mod，不写 BC 的数据、不改存档；卸载 = 删掉脚本刷新。

---

## 三、配置

配置存在 `localStorage["bcx-supplement.config.v1"]`，三种改法（v2.0 起推荐用面板）。

### 设置面板（v2.0 新增，推荐）

每条规则一张卡片，勾选即时生效并自动保存，不用记键名。

![BCX 补充包设置面板](docs/ui-panel-zh.png)

**界面语言（v2.1）：** 面板**默认英文**，右上角 `🌐 中文` 按钮切到中文（切过去后按钮显示 `🌐 EN`）。语言写进配置（`uiLang`），下次打开保持一致；也可以在聊天框用 `/bcxfix lang zh` / `/bcxfix lang en` 切。规则名、说明、参数提示、分类标签、底部按钮、`/bcxfix` 状态与表情规则自检都会跟着变。

英文界面长这样（[README.en.md](README.en.md) 用的就是这张图）：

![BCX Supplement settings panel (English)](docs/ui-panel-en.png)

**三个入口，打开的是同一个面板：**

| 入口 | 怎么进 |
|---|---|
| 偏好设置 → 扩展 | 游戏主界面 → Preferences → Extensions → 「BCX 补充包 / Supplement」（和 BCX 原版同一个位置） |
| 悬浮按钮 | 屏幕右侧的 `BCX` 圆钮，一眼就能看见（可在「通用 → 显示屏幕悬浮按钮」里关掉） |
| 聊天框 | 输入 `/bcxfix ui` 发送 |

**界面说明：**

- 顶部是分类标签，每个标着「已开启 / 总数」，例如 `听力 2/2`：全部 / 好友与视觉 / 听力 / 关系控制 / 房间管理 / 表情消息 / 通用；
- 每张卡片：勾选框 + 规则名 + 右侧对应的 BCX 原规则名（`alt_hide_friends` 这类，方便和 BCX 对照）+ 一句话说明 + `hook 2/2` 生效状态徽标；
- 规则自己的参数就在同一张卡片里，不用再去翻命令：白名单成员编号、可懂词表、公告文本、冷却毫秒、算作「头部」的装备分组；
- 底部：`全部开启` / `全部关闭` / `恢复默认`，右下角显示 `hook 6/6 生效`；
- `Esc` 或右上角 `×` 关闭，点面板外的空白处也能关。

规则的清单在脚本里的 `RULES` 数组（连同 `RULE_GROUPS` 分类），面板、`/bcxfix` 状态、开关列表全部由它生成——以后加一条规则只要在这张表里加一项，界面自动出现。

### 聊天框命令 `/bcxfix`

```
/bcxfix ui                    打开设置面板（等同于点悬浮按钮）
/bcxfix                       查看所有开关与白名单
/bcxfix off forbidNewSub      关掉某条（键名见下）
/bcxfix on forbidNewSub       打开
/bcxfix allowfriend 12345     把 12345 加进/移出「失明也可见」名单
/bcxfix allowhearing 12345    把 12345 加进/移出「语音白名单」
/bcxfix word hello            加/删「永远听得懂」的词
/bcxfix notice <文本>         改「表情消息被拦截」的公告文本（{name} 或 $name 会被替换成昵称）
/bcxfix emote                 表情消息规则自检（排查「不生效」先看这个）
/bcxfix group ItemHood        把某个装备分组加入/移出「头部栏」（默认 ItemHead + ItemHood）
/bcxfix lang en|zh            切换界面语言（默认英文），面板开着会立即重建
/bcxfix reset                 恢复默认（保留界面语言）
```

### 控制台

```js
BCXSupplement.openSettings();  // 打开设置面板
BCXSupplement.diag();          // 表情规则自检（同 /bcxfix emote）
BCXSupplement.config.partialHearingRandom = false;
BCXSupplement.config.partialHearingWords = ["hello", "please"];
BCXSupplement.save();      // 不 save 则刷新后丢失
BCXSupplement.status();    // 看 hook 是否都挂上了
```

### 键名一览

| 键 | 默认 | 含义 |
|---|---|---|
| `hideFriendsWhenBlind` | `true` | 完全失明（blind ≥ 3）时遮好友名字/编号并禁用蜂鸣 |
| `friendsVisible` | `[]` | 失明时仍可见的成员编号 |
| `partialHearing` | `true` | 部分听懂模糊语音 |
| `partialHearingRandom` | `true` | 每个词 25% 概率听懂 |
| `partialHearingWords` | `[]` | 永远听得懂的词 |
| `hearingWhitelist` | `true` | 语音白名单开关 |
| `hearingWhitelistMembers` | `[]` | 语音永远听得懂的成员 |
| `hearingWhitelistIgnoreGagged` | `false` | 对方被堵嘴时是否也听懂 |
| `forbidNewOwner` | `true` | 禁止换主人 / 离开主人 |
| `forbidNewSub` | `true` | 禁止收新 sub（试用转正不受影响） |
| `forbidReleaseSub` | `true` | 禁止放弃 sub |
| `forbidNewLover` | `true` | 禁止新恋人（恋爱→订婚→结婚不受影响） |
| `forbidBreakLover` | `true` | 禁止与恋人分手 |
| `limitAdminWhileRestrained` | `true` | 被束缚时禁掉除踢人/封禁外的房间管理动作 |
| `forbidEmoteWhileHeadOccupied` | `true` | 头部栏有物品时禁止发送表情消息（`*` 开头的 Emote 消息），并向房间公告 |
| `emoteBlockGroups` | `["ItemHead","ItemHood"]` | 哪些装备分组算「头部栏」。默认同时算 Head 栏和头套（很多面具/头罩其实是 `ItemHood`）；其它分组用 `/bcxfix group` 加 |
| `emoteBlockAtProtocol` | `false` | 协议层兜底：有的聊天增强 mod 绕过 `ChatRoomSendEmote` 直接发消息，打开后在 `ServerSend` 再堵一道 |
| `emoteNoticeMessage` | `"$name" tries to send an emotion, but failed due to he/she's in a mask` | 公告文本模板 |
| `emoteNoticeCooldownMs` | `1500` | 公告冷却，防止连发刷屏（拦截本身不受冷却影响） |
| `emoteKeepInputText` | `true` | 被拦下后把原文留在输入框，省得重打 |
| `uiFloatingButton` | `true` | 屏幕右侧显示 BCX 悬浮按钮（关掉后从「偏好设置 → 扩展」进设置面板） |
| `uiLang` | `"en"` | 界面语言，`"en"` 或 `"zh"`；面板右上角 `🌐` 按钮或 `/bcxfix lang` 修改，`/bcxfix reset` 不会重置它 |

---

## 四、实现要点

**Hook 目标全部是 R133 / R134 里仍被调用的函数**，不是「看起来还在」的废弃函数：

- `FriendListLoadFriendList`：同步构建好友列表 DOM，post-hook 能直接拿到 `.friend-list-row`（R134 在 `Screens/Character/FriendList/FriendList.js`）。
- `FriendListGetAvailableActions`： 「•••」菜单数据源（R134 返回 `FriendListActionDefinitions` 里的对象数组），动作 `id` 仍为 `delete / add / beep / reply / copy / react`，过滤 `beep` 等价于 BCX 当年的「禁用蜂鸣按钮」。
- `SpeechTransformProcess`：语音处理入口，接收方效果固定为 `["deafen"]`，所以只在这一支上动手。
- `ServerSend`：关系与房间管理最终都变成 `AccountOwnership` / `AccountLovership` / `ChatRoomAdmin` 消息，在这一层拦截比逐个菜单函数稳——R134 把管理界面改成 DOM 后，这一点更明显：界面函数换了一茬，协议名一个没变。

**延迟挂钩**：BC 的脚本按顺序同步加载，`bcModSdk` 出现时 `Screens/*.js` 里的函数可能还没定义。脚本对每个 hook 做「函数出现后再挂」，每 500ms 重试、最多 60 秒，所以不会因为加载顺序漏挂。

**优先级**：从 ModSDK 源码看，`hookFunction` 的 priority 越大越靠外层（先执行、后置代码最后执行）。所以过滤类 hook 用高优先级（10），保证看到的是最终结果。

### 设置面板怎么接进游戏（v2.0）

面板本身是普通 DOM（挂在 `document.body` 上，`z-index` 高于游戏画布），关键是入口用的是 BC 官方给第三方扩展的 API：

```js
PreferenceRegisterExtensionSetting({ Identifier, ButtonText, Image, load, run, click, exit, unload });
```

- 注册后按钮会出现在「偏好设置 → 扩展」里，BCX 原版也是这么挂的，所以玩家找得到；
- BC 在 `PreferenceSubscreenExtensionsRun` 里会**一直调 `run()` 而不画角色**，所以扩展界面必须自绘——我们塞的是自己的 DOM，`run` / `click` 留空即可；
- 从面板点 × 要主动调 `PreferenceSubscreenExtensionsClear()` 才能回到扩展列表；而 BC 自己收起界面时（`exit` / `unload`）**不要**再调它，否则会把自己又拉回列表。所以 `closeSettings(fromGame)` 用一个参数区分这两种情况。
- 另一条入口是聊天框 `/bcxfix ui` 和悬浮按钮，它们直接 `openSettings()`，不走偏好设置那套生命周期。

规则清单是单一数据源：`RULES`（每条规则 + `fields` 子参数）和 `RULE_GROUPS`（分类）。面板、`/bcxfix` 状态输出、`on|off` 的可用键名、`全部开启/关闭` 全都从这张表生成，加规则只需加一项，界面自动出现。

### 界面双语怎么做的（v2.1）

不维护两份 UI，也不做字符串替换，而是「同一份 DOM 按当前语言取值」：

- **规则名 / 说明 / 提示**都在 `RULES` 里成对写：`zh` / `en`、`desc` / `descEn`、`hint` / `hintEn`（两张「本补充包新增」的规则还多一个 `bcxEn`）。`nameOf(item)` 与 `pick(item, "desc")` 按 `lang()` 取一边，缺英文时自动回退中文。
- **面板外框**（标题、副标题、关闭提示、分类「全部」、底部三个按钮、`hook n/n` 徽标、悬浮按钮 tooltip、偏好设置入口名）放在 `L10N.zh` / `L10N.en` 两张表里，用 `t("key")` 取；带参数的（`hookSum`）存成函数。
- **命令输出**用行内二选一 `L("中文", "English")`，`/bcxfix` 状态与 `@bcxfix emote` 自检都会跟着语言走。
- **切换不重载页面**：`setLang()` 写 `uiLang` 后调 `rebuildSettings()`，把面板拆掉按新语言重建，并恢复原来的分类标签与滚动位置——所以从「关系控制」切语言不会跳回「全部」。
- **`/bcxfix reset` 不动 `uiLang`**：语言算界面偏好，不算规则，重置规则时保留。

以后新增规则/字段，只要把 `en` / `descEn` / `hintEn` 一起写进去，英文界面就自动完整；漏写会回退中文，不会出现空白。

### 新增规则「头部有物品时禁止发送表情消息」怎么实现的

先说清楚拦的是哪一个：**表情消息**是聊天内容，接收端 `Type: "Emote"`，在房间里显示成斜体的一段话；**表情图标**是角色脸上的 facial expression（脸红、皱眉之类）。两者在 BC 里毫无关系，这条规则管的是前者。

R133 / R134 里玩家主动发出的表情消息只有一条必经之路（R134：`Screens/Online/ChatRoom/ChatRoom.js:3581`），所有写法都收敛到同一个函数：

```
*文字                       聊天框输入，ChatRoom.js:3352 判断前缀
50%*文字                    带成功率的表情
/me 文字                     CommandsDefault.js:448
/attempt 50% 文字            CommandsDefault.js:455
/action 文字                 CommandsDefault.js:461（内部变成 **文字）
:文字                        MuStylePoses 打开时的另类写法
        ↓
ChatRoomSendEmote(msg)
        ↓
ChatRoomGenerateChatRoomChatMessage("Emote", msg)
        ↓
ServerSend("ChatRoomChat", { Type: "Emote", ... })
```

所以只 hook `ChatRoomSendEmote` 一个点就覆盖全部写法，拦下后不调 `next`，消息根本不会进入协议层。

几个细节：

- **判定条件**是 `InventoryGet(Player, "ItemHead")` 非空，也就是衣柜里 Head 那一栏有东西（面具、头套、帽子都算）。取不到 `InventoryGet` 时退回遍历 `Player.Appearance`。
- **为什么不在 `ServerSend` 兜底**：`WheelFortune.js:904/944/957` 有 3 处直接发 `Emote` 的自动旁白（转盘结果），那是游戏自带的叙述，不属于「玩家发表情」，在协议层拦会误伤。
- **输入框回填**：`ChatRoomSendChat` 在调用 `ChatRoomSendEmote` 之后会无条件清空输入框（`ChatRoom.js:3354`），所以拦下时用微任务把原文写回去，避免玩家白打一遍。不想要这个行为就把 `emoteKeepInputText` 设成 `false`。
- **公告用 `Type: "Emote"` 而不是 `"Action"`**。BC 收到 `Action` 会拿 `Content` 去 `TextQueryMultiple` 查本地化表（`ChatRoom.js:4562`），自定义文本会被替换成 `⚠️MISSING TEXT` 占位符；`Emote` 不查表。内容以 `*` 开头，接收端的 Emote 格式化逻辑（`ChatRoom.js:3782`）就不会再在句首补一遍发送者名字，最终在房间里显示为斜体的一段 `"Alice" tries to send an emotion, but failed due to he/she's in a mask`。
- **公告有 1.5 秒冷却**，但拦截本身每次都生效。
- 顺带一提，BC 自己也有语义相同的房主规则 `BlockEmote`（`ChatRoom.js:3502` 那句 `ChatRoomOwnerPresenceRule("BlockEmote")`），可以对照。

---

## 五、与 BCX 原规则的差异（重要）

补充包是**全局开关**，没有 BCX 那套「对谁生效」的条件系统：

1. **没有 per-target 条件**。BCX 的规则是按目标角色/关系逐条判定的（比如「仅当对象是你的主人时」）。本包是「开=对所有人生效」。如果你只想对特定人生效，请关掉对应开关、用 BCX 原生规则里仍然有效的部分，或改脚本。
2. **不读取 BCX 的白名单**。BCX 把 `allowedMembers` / `whitelistedMembers` 存在它自己的规则数据里，本包读不到，需要在 `/bcxfix` 里重新填一遍。
3. **关系拦截在协议层**，所以：
   - 拦截的是「消息发不出去」，界面上的按钮不会变灰；
   - 极端情况下（别的客户端/脚本直接发协议）依然能绕过——和 BCX 原规则同一水平。
4. **语音重建用的是自己的逐词算法**（和 BCX 一样逐词调 `SpeechTransformGagGarble`），随机序列与 BCX 不会逐字一致，但「听懂得比例」一致。
5. 一旦 BCX 官方修好了某条规则，请把本包对应开关关掉，避免重复处理。

---

## 六、自测清单

| 项目 | 操作 | 预期 |
|---|---|---|
| 好友遮罩 | 戴上使 blind ≥ 3 的眼罩 → 打开好友列表 | 名字变 `Someone`、编号变 `######`；白名单成员不变 |
| 好友搜索（R134） | 同上状态下，在好友列表搜索框里输入任意字 | 搜索框仍可用，不报错（v2.2.0 起遮罩只改格内 `span.friend-list-search-cell`，不破坏 R134 的排序/搜索节点） |
| 蜂鸣 | 同一状态下点好友行的「•••」 | 菜单里没有「Beep」项 |
| 正常状态 | 摘下眼罩再进好友列表 | 名字编号恢复（列表会重新渲染） |
| 部分听力 | 戴耳塞使 deaf ≥ 2，让普通角色说话 | 大部分音节模糊，约 1/4 的词可辨认 |
| 听力白名单 | 把对方编号加进 `allowhearing` | 她的话完整可读 |
| 关系控制 | 对没有关系的角色发起所有权提议 | 聊天框出现「你的规则不允许你收新的 sub」，提议未发出 |
| 试用转正 | 对自己的试用期 sub 点转正 | 正常发出（不受影响） |
| 管理限制 | 被束缚且是管理员，移动房间里的角色 | 提示「被束缚时不能进行房间管理操作」，动作未发出 |
| 踢人 | 同上，踢人 | 正常执行 |
| 头部有物品禁表情消息 | 在 Head 栏戴上任意物品，在聊天框输入 `*waves` 回车 | 消息没有发出，输入框里的文字被还回来，房间里出现斜体公告 `"Alice" tries to send an emotion, but failed due to he/she's in a mask` |
| 其他表情写法 | 同一状态下试 `/me waves`、`/action waves`、`/attempt 50% waves` | 同样被拦下、同样公告（共用 1.5s 冷却） |
| 普通说话 | 同一状态下输入 `hello`（不带 `*`） | 正常发出（本规则不管普通聊天） |
| 表情图标 | 同一状态下改脸上的表情（表情面板点选） | **不受影响**，正常生效（本规则不管表情图标） |
| 摘掉头饰 | 摘下 Head 栏物品再发 `*waves` | 正常发出 |
| 状态自查 | `/bcxfix` | 显示 15 个开关 + 白名单 + 「头部栏」当前物品 + hook 是否全部生效 |
| 表情规则自检 | `/bcxfix emote` | 显示开关、监控分组、hook 状态、每个分组里的物品、当前判定、已拦截次数 |
| 界面语言 | 面板右上角 `🌐` / `/bcxfix lang` | 英文 ⇄ 中文，切换后立即重建面板，选择记在 `uiLang` |
| 设置面板 | 偏好设置 → 扩展 → 「BCX 补充包 / Supplement」 | 面板打开，7 个分类标签、11 张规则卡，底部显示 `hook 6/6 生效` |
| 悬浮按钮 | 点屏幕右侧的 `BCX` 圆钮 | 同上；在「通用 → 显示屏幕悬浮按钮」里可以关掉它 |
| 面板开关 | 去掉「听力白名单」的勾 | 卡片变灰，刷新页面后仍是关闭状态（已写 localStorage） |
| 全部关闭/开启 | 点底部「全部关闭」再「全部开启」 | 所有卡片跟着变灰/恢复；表情规则随之失效/生效 |
| 关掉失明规则 | 失明状态下打开好友列表，再在面板里关掉「失明时隐藏在线好友」 | 已遮罩的行立刻恢复成真实名字与编号 |

如果 `/bcxfix` 里显示「未生效 hook」，把控制台的 `[BCX-Supplement]` 日志发我，多半是 BC 又改版了。

---

## 七、发版流程（改完怎么让篡改猴自动更新）

篡改猴是靠脚本头部的 `@version` 判断要不要更新的，所以每次改动只要守住三步：

1. **改代码**：编辑 `bcx-supplement.user.js`。
2. **提升版本号**：把头部 `// @version      2.2.0` 改成 `2.2.1`（小修小补）、`2.3.0`（加了新规则）或 `3.0.0`（界面/结构大改）。
   版本号必须按 `主.次.修订` 三段递增，**不变就不会更新**。
3. **推送**：

```bash
git add -A
git commit -m "fix: 修复 xxx"
git push
```

推送后最多 24 小时内（或手动点「检查用户脚本更新」）篡改猴就会拉到新版，刷新游戏页面生效。

如果要用命令行一键发版，可以装个 `npm` 脚本或用下面的小流程（改完直接跑）：

```bash
# 自动把 patch 号 +1，提交并推送
node -e "const fs=require('fs');const p='bcx-supplement.user.js';let s=fs.readFileSync(p,'utf8');s=s.replace(/@version\s+(\d+)\.(\d+)\.(\d+)/,(m,a,b,c)=>'@version      '+a+'.'+b+'.'+(+c+1));fs.writeFileSync(p,s);"
git commit -am "chore: bump version"
git push
```

### 中英文 README 必须同步

- `README.md` 是中文版，`README.en.md` 是英文版。**两份要一起改**：规则列表、配置键、行为说明、发版流程任一变动，都要在同一次提交里同步到两个文件。
- `CHANGELOG.md` 只保留一份（中文为主），纯文档改动也记一行。

`docs/BCX-rule-breakage-report.md` 是当初的排查报告，保留作为「为什么这么写」的依据，不参与运行。

---

## 八、规则不生效怎么查（以「头部有物品禁用表情消息」为例）

v1.2.2 起内置了自检命令，按这个顺序看（命令要敲在**游戏里的聊天输入框**，不是浏览器控制台——控制台里 `/` 会被当成正则开头，报 `Invalid regular expression`；控制台请用 `BCXSupplement.diag()`）：

1. **确认脚本版本**：篡改猴面板里必须是 `2.0.0` 或更新（要双语界面得 `2.1.0` 以上，要支持 R134 得 `2.2.0` 以上）。1.1.x 拦的是脸上的表情图标，不是 `*文字`；1.2.0/1.2.1 有下面表里的两个坑。手动点一次「检查用户脚本更新」，或重开安装页装一次。
2. **确认 6 个 hook 全绿**：控制台搜 `[BCX-Supplement]`，最后一行应为 `已加载 v2.2.0：6/6 个 hook 生效`；面板副标题会显示当前游戏版本（`Bondage Club R134`）。
3. **聊天框敲 `/bcxfix emote`**，逐项对照：
   - `开关 …：关` → `/bcxfix on forbidEmoteWhileHeadOccupied`
   - `ChatRoomSendEmote hook：未挂载` → BC 又改版了，把控制台日志发出来
   - `ItemHead：InventoryGet=空，扫描=空` 且 `ItemHood` 也是空 → 戴的东西不在默认分组，看下一行「身上头部相关分组」，把那个分组用 `/bcxfix group <分组>` 加进来
   - `当前判定：不会拦截` → 就是上面某一条没满足
4. **戴着头饰发一条 `*waves`，再看 `/bcxfix emote` 的「已拦截 N 次」**：
   - N 变成 1 → 规则在工作。若还是看到消息发出去了，说明有别的东西在替你发（宏、换行发送、别的 mod）
   - N 还是 0 → 消息根本没走 `ChatRoomSendEmote`（常见于 WCE 这类接管聊天框的 mod）→ `/bcxfix on emoteBlockAtProtocol` 再试

v1.2.2 修掉的两个问题，表现都是「完全没反应、控制台也不报错」：

| 问题 | 原因 | 修法 |
|---|---|---|
| 跨家族物品判不出来 | `InventoryGet` 内部还要求 `Group.Family === Player.AssetFamily`（`Inventory.js:681`），中立/跨家族头饰会被判成「没戴」 | 改成「先官方 API，取不到再直接扫 `Player.Appearance`」，不再比对家族 |
| SDK 已存在时脚本自己崩掉 | `waitForSdk()` 原先在文件靠前处调用，`bcModSdk` 已存在时会同步执行 `boot()`，此时后面 `let` 声明的状态还在 TDZ，hook 一触发就 `ReferenceError`，整个脚本不加载 | `waitForSdk()` 移到文件末尾，状态全部初始化后再启动 |

---

## 九、BC+ 在 R134 上点不动：用 bcplus-slot-click.user.js（不在本包内）

这个功能**故意不做进补充包**。v3.0.0 曾经把它内置成全屏转发，结果把 BCX 打挂了，原因如下。

### 为什么会冲突

BC R134：

```js
function InformationSheetClick() {}                                     // 空函数，没有调用点
function InformationSheetUnload() { ElementRemove(InformationSheetIDs.screen); }   // 只撤 DOM
function InformationSheetExit()   { CommonSetScreen(...); }                        // 才切屏幕
```

BCX 打开自己的子界面时调的是 `unloadInfoSheet()` → `InformationSheetUnload()`：DOM 撤掉了，**屏幕名还是 `"InformationSheet"`**，画布重新暴露，BC 原生通路

```
canvas click → GameClick → CommonClick → CurrentScreenFunctions.Click → InformationSheetClick
```

照常工作。如果这时候再按「屏幕名 == InformationSheet」补发一次 `InformationSheetClick`，同一次点击就被算两次：

| 你看到的 | 实际发生 |
|---|---|
| 规则勾选框无法启用 / 禁用 | 勾上又立刻取消 |
| Authority 权限页点不开 | 打开后同一帧又被关掉 |

所以「BCX 原来好好的，装了补丁才坏」是必然的，不是玄学。

### 现在的做法

`bcplus-slot-click.user.js`（独立脚本，v1.0.0）只接管 BC+ 那一个按钮格子：

- BC+ 的格子来自 `gui.js buttonSlot()`：候选 `[1815, 1700, 1585, 1470, 1355] × (y=685, 90×90)`；BCX 占 1815（BC+ 主动让开），LSCG「Littlish Club」占 1700、ABCL 占 1590。所以 BC+ 一定落在 `y=685` 这一行；
- 默认转发区域 `x=1355..1905, y=685..890`（BC+ 的五个候选 x 槽全包，纵向 685/765/800 三行全包），**并且**要求信息表 DOM 真的存在、点击目标不是画布本体、不是 `input/textarea/select/[contenteditable]`；
- 其余区域一个事件都不碰 —— BCX 的 Rules 勾选框 `x=1050`、Authority `x=1370` / `x=1815,y=305`、LSCG / ECHS 的图标全部原样。

### 排错

**控制台提示 `BCPlusSlotClick is not defined`** = 脚本没在页面上下文跑起来（没装 / 被禁用 / 被沙箱隔离）。用仓库里的控制台版最快定位：把 [`docs/bcplus-console-test.js`](docs/bcplus-console-test.js) 整段粘进 Console 回车。

- 打印「控制台版已安装」→ 逻辑没问题，油猴那边是安装或沙箱问题；v1.0.1 已加 `@inject-into page` 强制页面上下文，重装一次即可
- 打印「已存在 v…」→ 油猴脚本其实在跑，检查是不是版本还是 1.0.0
- 报错 → 把报错发出来

v1.0.1 起 API 同时挂在 `window` 和 `document` 上，沙箱环境下控制台敲 `document.BCPlusSlotClick.diag()` 也能看状态。


```js
BCPlusSlotClick.version        // "1.0.3"
BCPlusSlotClick.diag()         // 环境、区域、偏移、MouseX/MouseY
BCPlusSlotClick.log()          // 最近 20 次点击：target / reason / forwarded / canvas 坐标
BCPlusSlotClick.shift(6, 0)    // 转发坐标整体向右平移 6px（你觉得点偏了就调这个）
BCPlusSlotClick.region({ x: 1355, y: 685, w: 550, h: 205 })  // 改接管范围
BCPlusSlotClick.reset()        // 恢复默认
```

`log()` 里 `reason` 的含义：

| reason | 含义 |
|---|---|
| `bcplus-slot` | 落在 BC+ 格子里，已转发 |
| `outside-bcplus-slot` | 坐标不在接管范围内（附 `canvas` 实际坐标，可直接拿来校准） |
| `canvas-native` | 点在画布本体，BC 原生通路已经在处理，不重复转发 |
| `sheet-closed` | 信息表 DOM 不在（BCX 子界面打开时就是这种状态） |
| `native-input` | 点的是输入框 |

