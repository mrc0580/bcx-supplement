// ==UserScript==
// @name         BC+ 信息表按钮点击修复 (R134)
// @namespace    bcx-supplement.local
// @version      1.0.3
// @description  只修复 BC+ 在 BC R134 信息表上「图标可见、点了没反应」：R134 把 Information Sheet 改成 DOM 后 InformationSheetClick() 成了空函数。本脚本只在 BC+ 自己那个 90×90 的按钮格子里把点击转发回画布坐标，其他区域一律不碰，因此不会重复触发 BCX / LSCG / ECHS 的点击。
// @author       mrc0580
// @match        https://www.bondageprojects.elementfx.com/*
// @match        https://bondageprojects.elementfx.com/*
// @match        https://www.bondageeurope.com/*
// @match        https://www.bondage-europe.com/*
// @match        https://www.bondage-asia.com/*
// @match        https://www.bondageprojects.com/*
// @match        https://bondage-club.com/*
// @match        https://www.bondage-club.com/*
// @updateURL    https://mrc0580.github.io/bcx-supplement/bcplus-slot-click.user.js
// @downloadURL  https://mrc0580.github.io/bcx-supplement/bcplus-slot-click.user.js
// @supportURL   https://github.com/mrc0580/bcx-supplement/issues
// @homepageURL  https://github.com/mrc0580/bcx-supplement
// @run-at       document-idle
// @inject-into  page
// @grant        none
// ==/UserScript==

/**
 * 为什么不用「全屏转发」那一套（v3.0.0 的教训）
 * ---------------------------------------------------------------------------
 * BC R134 把 Information Sheet 从画布改写成 DOM：
 *   Screens/Character/InformationSheet/InformationSheet.js
 *     function InformationSheetClick() {}          ← 空函数，且没有调用点
 *     function InformationSheetUnload() { ElementRemove(InformationSheetIDs.screen); }
 *     function InformationSheetExit()   { CommonSetScreen(...); }
 *
 * BCX 打开自己的子界面时会先调用 InformationSheetUnload()（只撤 DOM，**屏幕名仍是
 * "InformationSheet"**），此后画布重新暴露，它靠 BC 原生通路拿点击：
 *   canvas click → GameClick → CommonClick → CurrentScreenFunctions.Click → InformationSheetClick
 * 如果这时再「按屏幕名判断、全屏转发一次 InformationSheetClick」，同一次点击会被算两次：
 * 勾选框勾上又取消、权限页开了又关。这就是 v3.0.0 把 BCX 打挂的原因。
 *
 * 所以本脚本只做一件事：当信息表 DOM 还在、且点击落在 BC+ 那个按钮格子内时，
 * 补一次 InformationSheetClick。其余任何情况（含点在画布本体、点在 BCX 界面上）都不动。
 *
 * BC+ 的格子（源码 gui.js buttonSlot()）：
 *   候选 [1815, 1700, 1585, 1470, 1355] × (y = 685, 90×90)
 *   BCX 装了就是 1815 被占（BC+ 主动让开），LSCG「Littlish Club」占 1700、ABCL 占 1590。
 *   但有些版本 / 有些环境下 BC+ 用的是更低的 y=765 或 y=800 那一行（它内部会把
 *   BCX 的旧按钮行 765 改成 800），所以默认接管整条右下角：
 *     x = 1355~1905（五格全包）、y = 685~890（三行全包）。
 *   这个范围刻意避开 BCX 的规则勾选框列 x=1050 / 1235 / 1370 之外的一切已知位置。
 */

(function () {
	'use strict';

	const existing = (() => {
		try { if (typeof unsafeWindow !== 'undefined' && unsafeWindow && unsafeWindow.BCPlusSlotClick) return unsafeWindow.BCPlusSlotClick; } catch (e) { /* noop */ }
		try { if (window.BCPlusSlotClick) return window.BCPlusSlotClick; } catch (e) { /* noop */ }
		try { if (document.BCPlusSlotClick) return document.BCPlusSlotClick; } catch (e) { /* noop */ }
		return null;
	})();
	if (existing) {
		console.log(`[BC+ Slot Click] 已存在（v${existing.version}），跳过重复安装`);
		return;
	}

	const VERSION = '1.0.3';
	const TAG = '[BC+ Slot Click]';
	const SHEET_ID = 'information-sheet-screen';

	/**
	 * 页面上下文。Violentmonkey / Tampermonkey 在某些设置下会把脚本放进沙箱，
	 * 这时 window 上的属性和 InformationSheetClick 都跟页面对不上：
	 * 脚本自己在跑，但控制台敲 BCPlusSlotClick 会说「未定义」，转发也调不到插件的 hook。
	 * @inject-into page 负责让脚本进页面上文；这里再用 unsafeWindow 兜一层。
	 */
	const PAGE = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;
	const pageFn = (name) => {
		try { if (PAGE && typeof PAGE[name] === 'function') return PAGE[name]; } catch (e) { /* noop */ }
		try { if (typeof globalThis[name] === 'function') return globalThis[name]; } catch (e) { /* noop */ }
		return null;
	};

	/** BC+ 按钮所在的那一行（画布坐标，2000×1000） */
	const DEFAULT_REGION = { x: 1355, y: 685, w: 550, h: 205 };

	let region = { ...DEFAULT_REGION };
	/** 出问题时可以把转发坐标整体平移几个像素（BCPlusSlotClick.shift(4, 0)） */
	let shift = { x: 0, y: 0 };
	let forwarded = 0;
	let skipped = 0;
	let lastPointer = { x: 0, y: 0, valid: false };
	const clicks = [];

	/** 真需要原生输入的元素：点了是打字/选择，绝不能抢 */
	const NATIVE_INPUT = 'input, textarea, select, option, [contenteditable=""], [contenteditable="true"]';

	function canvasEl() {
		try {
			const mc = PAGE.MainCanvas;
			if (mc && mc.canvas) return mc.canvas;
		} catch (e) { /* noop */ }
		try {
			if (typeof MainCanvas !== 'undefined' && MainCanvas && MainCanvas.canvas) return MainCanvas.canvas;
		} catch (e) { /* noop */ }
		return document.getElementById('MainCanvas');
	}

	/** 信息表 DOM 是否真的开着（不是看屏幕名 —— BCX 菜单打开时屏幕名仍是 InformationSheet） */
	function sheetOpen() {
		return !!document.getElementById(SHEET_ID);
	}

	/** 与 BC 的 GamePointerMove 逐字一致 */
	function toCanvas(clientX, clientY) {
		const cv = canvasEl();
		if (!cv) return null;
		const w = cv.clientWidth || cv.width;
		const h = cv.clientHeight || cv.height;
		if (!w || !h) return null;
		const x = Math.round((clientX - cv.offsetLeft) * 2000 / w);
		const y = Math.round((clientY - cv.offsetTop) * 1000 / h);
		if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
		return { x, y };
	}

	function inRegion(c) {
		const r = region;
		return c.x >= r.x && c.x < r.x + r.w && c.y >= r.y && c.y < r.y + r.h;
	}

	function setMouse(x, y) {
		try { PAGE.MouseX = x; } catch (e) { /* noop */ }
		try { PAGE.MouseY = y; } catch (e) { /* noop */ }
		try { if (PAGE !== window) { window.MouseX = x; window.MouseY = y; } } catch (e) { /* noop */ }
	}

	function remember(ev) {
		if (typeof ev.clientX !== 'number' || typeof ev.clientY !== 'number') return;
		if (ev.clientX === 0 && ev.clientY === 0) return; // 合成 click 的占位坐标
		lastPointer = { x: ev.clientX, y: ev.clientY, valid: true };
	}

	function point(ev) {
		const zero = ev.clientX === 0 && ev.clientY === 0;
		if ((ev.detail === 0 || zero) && lastPointer.valid) return { x: lastPointer.x, y: lastPointer.y, synthetic: true };
		return { x: ev.clientX, y: ev.clientY, synthetic: false };
	}

	/** 判断这一次点击要不要补发 */
	function decide(ev) {
		if (!ev.isTrusted) return { ok: false, reason: 'untrusted' };
		if (ev.button !== undefined && ev.button !== 0) return { ok: false, reason: 'not-left' };
		if (!sheetOpen()) return { ok: false, reason: 'sheet-closed' };
		const target = ev.target;
		if (!(target instanceof Element)) return { ok: false, reason: 'target-not-element' };
		if (target === canvasEl()) return { ok: false, reason: 'canvas-native' }; // BC 原生通路已经在处理
		if (!target.closest('#' + SHEET_ID)) return { ok: false, reason: 'outside-sheet' };
		if (target.closest(NATIVE_INPUT)) return { ok: false, reason: 'native-input' };
		const pt = point(ev);
		const c = toCanvas(pt.x, pt.y);
		if (!c) return { ok: false, reason: 'no-canvas' };
		const shifted = { x: c.x + shift.x, y: c.y + shift.y };
		if (!inRegion(shifted)) return { ok: false, reason: 'outside-bcplus-slot', canvas: [c.x, c.y] };
		return { ok: true, reason: 'bcplus-slot', canvas: [shifted.x, shifted.y], raw: [c.x, c.y], synthetic: pt.synthetic };
	}

	function forward(state) {
		const handler = pageFn('InformationSheetClick');
		if (!handler) return false;
		setMouse(state.canvas[0], state.canvas[1]);
		try {
			handler();
			forwarded++;
			return true;
		} catch (e) {
			console.warn(`${TAG} 调用 InformationSheetClick 失败`, e);
			return false;
		}
	}

	/**
	 * 转发后自检：BC+ 正常接管时会调用 InformationSheetExit()，信息表 DOM 随即消失。
	 * 700ms 后 DOM 还在，说明点击送到了 BC+ 但被它自己的准入判断挡下
	 * （手被绑 / 无对方 BC+ 数据权限 / 正处于 BCX 子界面），不再是坐标问题。
	 */
	let hints = 0;
	function verifyForwarded() {
		if (hints >= 3) return;
		setTimeout(() => {
			if (!sheetOpen()) return;
			hints++;
			console.info(`${TAG} 点击已送到 BC+，但信息表没关 —— BC+ 自己的准入判断挡下了（手被绑 / 无对方 BC+ 数据权限 / 正处于 BCX 子界面），不是坐标问题。第 ${hints}/3 次提醒`);
		}, 700);
	}

	function record(entry) {
		clicks.push(entry);
		if (clicks.length > 20) clicks.shift();
	}

	function onPointerMove(ev) {
		remember(ev);
		// 只在 BC+ 那行里同步坐标，避免把 BCX / BC 自己的 hover 判断带偏
		if (!sheetOpen()) return;
		const c = toCanvas(ev.clientX, ev.clientY);
		if (!c) return;
		const shifted = { x: c.x + shift.x, y: c.y + shift.y };
		if (!inRegion(shifted)) return;
		setMouse(shifted.x, shifted.y);
	}

	function onPointerDown(ev) {
		remember(ev);
	}

	function onClick(ev) {
		remember(ev);
		const state = decide(ev);
		const target = ev.target instanceof Element ? ev.target : null;
		const entry = {
			time: new Date().toISOString().slice(11, 19),
			target: target
				? `${target.tagName.toLowerCase()}${target.id ? '#' + target.id : ''}${target.classList.length ? '.' + [...target.classList].slice(0, 3).join('.') : ''}`
				: String(ev.target),
			reason: state.reason,
			forwarded: false,
			canvas: state.canvas || state.raw || null,
		};
		if (state.ok) {
			entry.synthetic = state.synthetic ? 'yes' : '';
			entry.forwarded = forward(state);
			if (entry.forwarded) verifyForwarded();
			else skipped++;
		}
		record(entry);
	}

	document.addEventListener('pointermove', onPointerMove, true);
	document.addEventListener('pointerdown', onPointerDown, true);
	document.addEventListener('click', onClick, true);

	const API = {
		version: VERSION,
		/** 只读：默认区域 */
		defaultRegion: () => ({ ...DEFAULT_REGION }),
		/** 查看/修改转发区域（画布坐标） */
		region(v) {
			if (v && [v.x, v.y, v.w, v.h].every((n) => typeof n === 'number' && Number.isFinite(n))) {
				region = { x: v.x, y: v.y, w: v.w, h: v.h };
				console.log(`${TAG} 区域 =`, region);
			}
			return { ...region };
		},
		/** 坐标整体平移：BCPlusSlotClick.shift(6, 0) */
		shift(dx, dy) {
			shift = { x: Number(dx) || 0, y: Number(dy) || 0 };
			console.log(`${TAG} 平移 =`, shift);
			return { ...shift };
		},
		/** 临时恢复默认 */
		reset() {
			region = { ...DEFAULT_REGION };
			shift = { x: 0, y: 0 };
			console.log(`${TAG} 已恢复默认区域与偏移`);
			return { region: { ...region }, shift: { ...shift } };
		},
		forwarded: () => forwarded,
		log() {
			console.table(clicks.map((c) => ({
				time: c.time,
				target: c.target,
				reason: c.reason,
				forwarded: c.forwarded,
				canvas: c.canvas ? c.canvas.join(',') : '',
				synthetic: c.synthetic || '',
			})));
			return clicks.slice();
		},
		diag() {
			const cv = canvasEl();
			const out = {
				version: VERSION,
				sheetOpen: sheetOpen(),
				region: { ...region },
				shift: { ...shift },
				canvas: cv ? { offset: [cv.offsetLeft, cv.offsetTop], client: [cv.clientWidth, cv.clientHeight] } : null,
				MouseX: (() => { try { return PAGE.MouseX; } catch (e) { return 'err'; } })(),
				MouseY: (() => { try { return PAGE.MouseY; } catch (e) { return 'err'; } })(),
				pageContext: PAGE === window ? 'window' : 'unsafeWindow',
				informationSheetClickVisible: !!pageFn('InformationSheetClick'),
				mainCanvasVisible: !!canvasEl(),
				informationSheetClick: (() => {
					const fn = pageFn('InformationSheetClick');
					if (!fn) return 'not-visible';
					try { return Function.prototype.toString.call(fn).slice(0, 120); } catch (e) { return 'err'; }
				})(),
				forwarded,
				skipped,
				lastPointer,
			};
			console.log(TAG, out);
			return out;
		},
	};

	// 三处都挂上：页面上下文一处，document 一处（沙箱环境下控制台也能直接敲）
	try { PAGE.BCPlusSlotClick = API; } catch (e) { /* noop */ }
	try { window.BCPlusSlotClick = API; } catch (e) { /* noop */ }
	try { document.BCPlusSlotClick = API; } catch (e) { /* noop */ }

	console.log(`${TAG} v${VERSION} 已安装（只接管 BC+ 按钮格子 y=${region.y}~${region.y + region.h}，画布点击函数可见：${pageFn('InformationSheetClick') ? '是' : '否'}）`);
})();
