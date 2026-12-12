/**
 * BC+ 信息表按钮点击修复 —— 控制台版（v1.0.1）
 * ---------------------------------------------------------------------------
 * 用法：在游戏页面按 F12 → Console，把本文件内容整段粘进去回车。
 * 作用与主包 bcx-supplement.user.js v3.2.0 内置的转发层完全相同，但直接跑在页面上下文里，
 * 不受油猴沙箱影响。刷新页面即失效（只是验证 + 应急用）。
 *
 * 判断方法：
 *   - 粘完打印「控制台版已安装 v1.0.1」→ 说明逻辑能跑，油猴那边没生效就是安装/沙箱问题；
 *   - 粘完打印「已存在 v…」→ 油猴脚本其实在跑，问题在别处；
 *   - 粘完报错 → 把报错发出来。
 */
(function () {
	'use strict';
	if (window.BCPlusSlotClick || document.BCPlusSlotClick) {
		const v = (window.BCPlusSlotClick || document.BCPlusSlotClick).version;
		console.log(`[BC+ Slot Click] 已存在 v${v}，跳过控制台版安装`);
		return;
	}

	const VERSION = '3.2.0-console';
	const SHEET_ID = 'information-sheet-screen';
	const DEFAULT_REGION = { x: 1355, y: 685, w: 550, h: 205 };
	let region = { ...DEFAULT_REGION };
	let shift = { x: 0, y: 0 };
	let forwarded = 0;
	let lastPointer = { x: 0, y: 0, valid: false };
	const clicks = [];
	const NATIVE_INPUT = 'input, textarea, select, option, [contenteditable=""], [contenteditable="true"]';

	const canvasEl = () => {
		try { if (MainCanvas && MainCanvas.canvas) return MainCanvas.canvas; } catch (e) { /* noop */ }
		return document.getElementById('MainCanvas');
	};
	const sheetOpen = () => !!document.getElementById(SHEET_ID);

	function toCanvas(clientX, clientY) {
		const cv = canvasEl();
		if (!cv) return null;
		const w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
		if (!w || !h) return null;
		return {
			x: Math.round((clientX - cv.offsetLeft) * 2000 / w),
			y: Math.round((clientY - cv.offsetTop) * 1000 / h),
		};
	}

	function inRegion(c) {
		return c.x >= region.x && c.x < region.x + region.w && c.y >= region.y && c.y < region.y + region.h;
	}

	function decision(ev) {
		if (!ev.isTrusted) return { ok: false, reason: 'untrusted' };
		if (ev.button !== undefined && ev.button !== 0) return { ok: false, reason: 'not-left' };
		if (!sheetOpen()) return { ok: false, reason: 'sheet-closed' };
		const t = ev.target;
		if (!(t instanceof Element)) return { ok: false, reason: 'target-not-element' };
		if (t === canvasEl()) return { ok: false, reason: 'canvas-native' };
		if (!t.closest('#' + SHEET_ID)) return { ok: false, reason: 'outside-sheet' };
		if (t.closest(NATIVE_INPUT)) return { ok: false, reason: 'native-input' };
		const zero = ev.clientX === 0 && ev.clientY === 0;
		const px = (ev.detail === 0 || zero) && lastPointer.valid ? lastPointer.x : ev.clientX;
		const py = (ev.detail === 0 || zero) && lastPointer.valid ? lastPointer.y : ev.clientY;
		const c = toCanvas(px, py);
		if (!c) return { ok: false, reason: 'no-canvas' };
		const s = { x: c.x + shift.x, y: c.y + shift.y };
		if (!inRegion(s)) return { ok: false, reason: 'outside-bcplus-slot', canvas: [c.x, c.y] };
		return { ok: true, reason: 'bcplus-slot', canvas: [s.x, s.y] };
	}

	function onClick(ev) {
		if (typeof ev.clientX === 'number' && !(ev.clientX === 0 && ev.clientY === 0)) {
			lastPointer = { x: ev.clientX, y: ev.clientY, valid: true };
		}
		const st = decision(ev);
		const t = ev.target instanceof Element ? ev.target : null;
		const entry = {
			target: t ? `<${t.tagName.toLowerCase()}${t.id ? '#' + t.id : ''}>` : String(ev.target),
			reason: st.reason,
			forwarded: false,
			canvas: st.canvas || null,
		};
		if (st.ok && typeof InformationSheetClick === 'function') {
			MouseX = st.canvas[0];
			MouseY = st.canvas[1];
			try { InformationSheetClick(); forwarded++; entry.forwarded = true; } catch (e) { console.warn(e); }
		}
		clicks.push(entry);
		if (clicks.length > 20) clicks.shift();
	}

	function onMove(ev) {
		if (typeof ev.clientX !== 'number' || (ev.clientX === 0 && ev.clientY === 0)) return;
		lastPointer = { x: ev.clientX, y: ev.clientY, valid: true };
		if (!sheetOpen()) return;
		const c = toCanvas(ev.clientX, ev.clientY);
		if (!c) return;
		const s = { x: c.x + shift.x, y: c.y + shift.y };
		if (inRegion(s)) { MouseX = s.x; MouseY = s.y; }
	}

	document.addEventListener('click', onClick, true);
	document.addEventListener('pointermove', onMove, true);

	const API = {
		version: VERSION,
		region(v) {
			if (v && [v.x, v.y, v.w, v.h].every((n) => typeof n === 'number')) region = { ...v };
			return { ...region };
		},
		shift(dx, dy) { shift = { x: Number(dx) || 0, y: Number(dy) || 0 }; return { ...shift }; },
		reset() { region = { ...DEFAULT_REGION }; shift = { x: 0, y: 0 }; return true; },
		forwarded: () => forwarded,
		log() { console.table(clicks.map((c) => ({ ...c, canvas: c.canvas ? c.canvas.join(',') : '' }))); return clicks.slice(); },
		diag() {
			const cv = canvasEl();
			const out = {
				version: VERSION,
				sheetOpen: sheetOpen(),
				region: { ...region },
				shift: { ...shift },
				canvas: cv ? { offset: [cv.offsetLeft, cv.offsetTop], client: [cv.clientWidth, cv.clientHeight] } : null,
				MouseX: typeof MouseX === 'undefined' ? 'undefined' : MouseX,
				MouseY: typeof MouseY === 'undefined' ? 'undefined' : MouseY,
				informationSheetClick: typeof InformationSheetClick === 'function'
					? Function.prototype.toString.call(InformationSheetClick).slice(0, 120)
					: 'not-visible',
				forwarded,
			};
			console.log('[BC+ Slot Click]', out);
			return out;
		},
	};
	window.BCPlusSlotClick = API;
	document.BCPlusSlotClick = API;
	console.log(`[BC+ Slot Click] 控制台版已安装 v${VERSION}；InformationSheetClick 可见=${typeof InformationSheetClick === 'function'}`);
})();
