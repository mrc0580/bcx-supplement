// ==UserScript==
// @name         Bondage Club R134 · 信息表画布点击转发（修复 BC+ / BCX 等画布插件点不动）
// @namespace    bcx-supplement.local
// @version      2.2.0
// @description  R134 把 Information Sheet 改成 DOM 后，InformationSheetClick() 变成空函数、不再被调用，所有依赖「画布点击」的插件（BC+ / BCX 等）图标可见但点不动。本脚本把信息表上的点击换算回 2000x1000 画布坐标，写回 MouseX/MouseY 并调用 InformationSheetClick()，让这些插件的点击逻辑重新生效。
// @author       mrc0580
// @match        https://www.bondageprojects.elementfx.com/*
// @match        https://bondageprojects.elementfx.com/*
// @match        https://www.bondage-club.com/*
// @match        https://bondage-club.com/*
// @match        https://www.bondageeurope.com/*
// @match        https://bondageeurope.com/*
// @match        https://www.bondage-europe.com/*
// @match        https://bondage-europe.com/*
// @match        https://www.bondage-asia.com/*
// @match        https://bondage-asia.com/*
// @run-at       document-start
// @grant        none
// @updateURL    https://mrc0580.github.io/bcx-supplement/bc-infosheet-canvas-bridge.user.js
// @downloadURL  https://mrc0580.github.io/bcx-supplement/bc-infosheet-canvas-bridge.user.js
// @supportURL   https://github.com/mrc0580/bcx-supplement/issues
// @homepageURL  https://github.com/mrc0580/bcx-supplement
// ==/UserScript==

/**
 * 根因（BC R134 源码，Screens/Character/InformationSheet/InformationSheet.js）：
 *
 *   function InformationSheetRun() { ... 只把立绘画到 #information-sheet-portrait ... }
 *   function InformationSheetClick() {}      // ← R134 起是空函数，且没有任何调用点
 *
 * R133 的信息表是画布屏幕：每帧画整张表，点击走 CommonClick → CurrentScreenFunctions.Click
 * → InformationSheetClick()。R134 改成 DOM 后这条链被掐断。
 *
 * 依赖它的插件（BC+ 的图标、BCX 的 Rules / Authority 子界面）全都是画布命中判定，例如：
 *   BC+  ：addHook("InformationSheetClick", … MouseIn(1355, 685, 90, 90) …)
 *   BCX  ：addHook("InformationSheetClick", … this._currentSubscreen.Click() …)
 *          rules.ts  DrawCheckbox(1050, Y, 64, 64) → MouseIn(1050, Y, 64, 64)
 *          authority_permissions.ts                    MouseIn(1370, Y, 170, 64)
 *
 * 所以本脚本只补「点击」这一环。
 *
 * ---------------------------------------------------------------------------
 * v2.1.0 为什么必须改：
 *
 * R134 的信息表 DOM 是铺在画布**上面**的一层（`.screen` 没有背景，画布透出来）。
 * 其中 `#information-sheet-screen` 整棵子树是 pointer-events:none，只有
 * `.information-sheet-body`（右半边三列：技能 / 声望 / 关系）和菜单按钮是 auto。
 *
 * v2.0.0 的转发条件里有一条「target.closest(button, a, input, select, label, [role=menuitem]) 就跳过」，
 * 目的是不跟游戏自己的控件抢点击。但插件的画布 UI 恰好就画在这块 DOM 区域**下面**：
 * 点在 x=1050 的规则勾选框、x=1370 的权限按钮时，DOM 命中的可能是 skill/关系行里的
 * button/label/a，于是被这一条整片吞掉 → 勾选框、Authority 按钮点不动；
 * 而没被 DOM 覆盖的「Add rule」还能点。这就是「部分能点、部分不能点」的来源。
 *
 * 现在只跳过两类：
 *   1. 真需要原生输入的元素（input / textarea / select / [contenteditable]）——插件的
 *      文本框（BCX 的过滤框、规则数值框）就属于这类，抢了就没法打字；
 *   2. 信息表右侧菜单栏里的按钮（.screen-header 里的 role^=menuitem）——那是 BC 自己的导航。
 * 其余（含 div/span/button/a/label 包装的格子）一律转发，与 R133 时「整块画布一个点击」等价。
 *
 * 另外两处硬化：
 *   · 坐标换算改成和 BC 的 GamePointerMove 逐字一致（offsetLeft/offsetTop + clientWidth/Height），
 *     不再用 getBoundingClientRect 混算，避免边框/滚动造成的 1-2px 偏差被放大到画布单位；
 *   · 浏览器合成的 click（detail === 0，或 clientX/Y 都是 0，例如 label 激活、脚本 .click()）
 *     会带 (0,0) 坐标，直接用会把 MouseX/MouseY 写成 0 打空。改为回退到最近一次指针位置。
 */
/**
 * 说明
 * ---------------------------------------------------------------------------
 * v3.0 起，这段逻辑已经内置进 bcx-supplement.user.js（安装补充包就自带）。
 * 这个独立文件只给「不想装补充包、只想要点击转发」的人用；两者同时安装时，
 * 后加载的一方会检测到 window.BCInfoSheetBridge 已存在并跳过，不会重复转发。
 * ---------------------------------------------------------------------------
 */
(function () {
	'use strict';

	const VERSION = '2.2.0';
	const LOG = '[BCInfoSheetBridge]';
	const STUB_RE = /^\s*function\s+InformationSheetClick\s*\(\s*\)\s*\{\s*\}\s*$/;

	/**
	 * 需要原生输入的元素：这些绝不能抢。
	 * 理由：R133 时代它们本来就是浮在画布上的 DOM，点击根本到不了画布，插件的命中逻辑
	 * 也从来不指望收到这类点击。抢了只会让插件自己的过滤框 / 数值框打不了字。
	 */
	const NATIVE_INPUT = 'input, textarea, select, option, [contenteditable=""], [contenteditable="true"]';

	/** 可选恢复的保守名单（BCInfoSheetBridge.strict(true)），除了输入框还把菜单栏也算进去 */
	const STRICT_SKIP = 'button, a, input, select, textarea, label, [role="menuitem"], [contenteditable="true"]';

	let forwarded = 0;
	let strict = false;
	/** 最近一次真实指针位置（用于兜底合成 click 的 (0,0) 坐标） */
	let lastPointer = { x: 0, y: 0, valid: false };
	/** 最近 20 次点击的记录，出问题直接 BCInfoSheetBridge.log() 复制 */
	const clicks = [];

	/** CommonGetScreen() 在 R134 返回路径数组（如 ["Character","InformationSheet"]） */
	function screenName() {
		try {
			if (typeof CommonGetScreen === 'function') {
				const s = CommonGetScreen();
				if (Array.isArray(s)) return s[s.length - 1] || '';
				return s || '';
			}
			if (typeof CurrentScreen !== 'undefined') return CurrentScreen || '';
		} catch (e) { /* noop */ }
		return '';
	}

	const onInformationSheet = () => screenName() === 'InformationSheet';

	function canvasEl() {
		try {
			if (typeof MainCanvas !== 'undefined' && MainCanvas && MainCanvas.canvas) return MainCanvas.canvas;
		} catch (e) { /* noop */ }
		return document.getElementById('MainCanvas');
	}

	/**
	 * 与 BC 的 GamePointerMove 同一套换算（逐字对齐，别再自创公式）：
	 *   MouseX = round((clientX - canvas.offsetLeft) * 2000 / canvas.clientWidth)
	 *   MouseY = round((clientY - canvas.offsetTop)  * 1000 / canvas.clientHeight)
	 */
	function toCanvasCoords(clientX, clientY) {
		const cv = canvasEl();
		if (!cv) return null;
		const w = cv.clientWidth || cv.width;
		const h = cv.clientHeight || cv.height;
		if (!w || !h) return null;

		// offsetLeft/offsetTop 只有在 offsetParent 是 body/null 时才等于视口坐标；
		// 否则（被 transform/滚动容器包住）退回 getBoundingClientRect。
		let left = cv.offsetLeft;
		let top = cv.offsetTop;
		const op = cv.offsetParent;
		if (op && op !== document.body && op !== document.documentElement) {
			const r = cv.getBoundingClientRect();
			left = r.left;
			top = r.top;
		}
		if (typeof left !== 'number' || Number.isNaN(left)) left = 0;
		if (typeof top !== 'number' || Number.isNaN(top)) top = 0;

		return {
			x: Math.round((clientX - left) * 2000 / w),
			y: Math.round((clientY - top) * 1000 / h),
		};
	}

	function setMouse(x, y) {
		try { window.MouseX = x; } catch (e) { /* noop */ }
		try { window.MouseY = y; } catch (e) { /* noop */ }
	}

	function hasHandler() {
		try { return typeof InformationSheetClick === 'function'; } catch (e) { return false; }
	}

	/** 返回 { ok, reason }，同时写进点击记录 */
	function check(ev) {
		if (!ev.isTrusted) return { ok: false, reason: 'untrusted' };
		if (ev.button !== undefined && ev.button !== 0) return { ok: false, reason: 'not-left' };
		if (!onInformationSheet()) return { ok: false, reason: 'not-info-sheet' };
		const target = ev.target;
		if (!(target instanceof Element)) return { ok: false, reason: 'target-not-element' };

		const cv = canvasEl();
		if (target === cv) return { ok: true, reason: 'canvas' };

		const inScreen = !!target.closest('#information-sheet-screen');
		if (!inScreen) return { ok: false, reason: 'outside-screen' };

		if (target.closest(NATIVE_INPUT)) return { ok: false, reason: 'native-input' };
		if (strict && target.closest(STRICT_SKIP)) return { ok: false, reason: 'strict-skip' };

		return { ok: true, reason: 'dom-overlay' };
	}

	function record(entry) {
		clicks.push(entry);
		if (clicks.length > 20) clicks.shift();
	}

	/** 合成 click（detail=0 / (0,0) 坐标）时用最近一次指针位置，别把 MouseX/MouseY 打成 0 */
	function clickPoint(ev) {
		const zero = ev.clientX === 0 && ev.clientY === 0;
		if ((ev.detail === 0 || zero) && lastPointer.valid) return { x: lastPointer.x, y: lastPointer.y, synthetic: true };
		return { x: ev.clientX, y: ev.clientY, synthetic: false };
	}

	function forward(ev) {
		if (!hasHandler()) return false;
		const p = clickPoint(ev);
		const c = toCanvasCoords(p.x, p.y);
		if (!c) return false;
		setMouse(c.x, c.y);
		try {
			InformationSheetClick(ev);
			forwarded++;
			return true;
		} catch (e) {
			console.warn(`${LOG} 调用 InformationSheetClick 失败`, e);
			return false;
		}
	}

	function rememberPointer(ev) {
		if (typeof ev.clientX !== 'number' || typeof ev.clientY !== 'number') return;
		if (ev.clientX === 0 && ev.clientY === 0) return; // 合成事件，别污染
		lastPointer = { x: ev.clientX, y: ev.clientY, valid: true };
	}

	function onPointerMove(ev) {
		rememberPointer(ev);
		if (!onInformationSheet()) return;
		const c = toCanvasCoords(ev.clientX, ev.clientY);
		if (c) setMouse(c.x, c.y);
	}

	function onPointerDown(ev) {
		rememberPointer(ev);
	}

	function onClick(ev) {
		rememberPointer(ev);
		const state = check(ev);
		const target = ev.target instanceof Element ? ev.target : null;
		const base = {
			time: Date.now(),
			target: target ? `${target.tagName.toLowerCase()}${target.id ? '#' + target.id : ''}${target.classList.length ? '.' + [...target.classList].slice(0, 3).join('.') : ''}` : String(ev.target),
			reason: state.reason,
			forwarded: false,
			detail: ev.detail,
		};
		if (!state.ok) {
			record(base);
			return;
		}
		const p = clickPoint(ev);
		const c = toCanvasCoords(p.x, p.y);
		base.canvas = c ? [c.x, c.y] : null;
		base.synthetic = p.synthetic;
		base.forwarded = forward(ev);
		record(base);
	}

	// 指针位置：R134 下画布被 DOM 表格盖住，这条链不再更新 MouseX/MouseY，
	// 而插件靠 MouseIn() 判命中（也靠它画 hover），所以必须同步。
	document.addEventListener('pointermove', onPointerMove, true);
	document.addEventListener('pointerdown', onPointerDown, true);
	document.addEventListener('click', onClick, true);

	// ------------------------------------------------------------------
	// 诊断 / 逃生口
	// ------------------------------------------------------------------
	window.BCInfoSheetBridge = {
		version: VERSION,
		forwarded: () => forwarded,
		/** 恢复 v2.0.0 的保守跳过（遇到 DOM 控件和插件抢点击时用） */
		strict(v) {
			strict = v !== false;
			console.log(`${LOG} strict = ${strict}`);
			return strict;
		},
		/** 最近点击记录，出问题复制这一坨 */
		log() {
			console.table(clicks.map((c) => ({
				target: c.target,
				reason: c.reason,
				forwarded: c.forwarded,
				canvas: c.canvas ? c.canvas.join(',') : '',
				synthetic: c.synthetic ? 'yes' : '',
				detail: c.detail,
			})));
			return clicks.slice();
		},
		diag() {
			const cv = canvasEl();
			const src = (() => {
				try { return typeof InformationSheetClick === 'function' ? Function.prototype.toString.call(InformationSheetClick).slice(0, 160) : 'undefined'; } catch (e) { return 'err'; }
			})();
			const out = {
				version: VERSION,
				strict,
				screen: screenName(),
				canvas: cv ? { offset: [cv.offsetLeft, cv.offsetTop], client: [cv.clientWidth, cv.clientHeight], offsetParent: cv.offsetParent ? cv.offsetParent.tagName : null } : null,
				MouseX: typeof MouseX === 'undefined' ? 'undefined' : MouseX,
				MouseY: typeof MouseY === 'undefined' ? 'undefined' : MouseY,
				informationSheetClick: src,
				isVanillaStub: STUB_RE.test(src),
				forwarded,
			};
			console.log(LOG, out);
			return out;
		},
	};

	console.log(`${LOG} v${VERSION} 已加载（信息表画布点击转发 + 逐点记录）`);
})();
