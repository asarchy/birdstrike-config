// スティック位置の表示
//   灰の点 = 生値（キャリブレーション + 方向スケール適用後） / アクセント色の点 = 実際の出力
//   赤帯 = 内側デッドゾーン（出力 0）、破線 = 外側デッドゾーン（ここで最大）
//   橙の枠 = 対角スケールによる出力の到達範囲 (min(正方形, 楕円))
import { useEffect, useRef } from 'react';
import { bs, useConfig, useLive, SP } from '../birdstrike';

// ファーム scalePct(): 0 は 100% 扱い
const scalePct = (v: number) => (v === 0 ? 100 : v) / 100;
const TRAIL = 24;

function theme() {
	const cs = getComputedStyle(document.documentElement);
	const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
	return {
		grid: v('--border', '#2a3039'), ring: v('--border2', '#353c48'),
		bg: v('--panel2', '#1d2128'), muted: v('--muted', '#8f98a5'),
		accent: v('--accent', '#4da3ff'), warn: v('--accent2', '#ffb54d'), err: v('--err', '#ff6b6b'),
	};
}

// "#rrggbb" + alpha -> rgba()
function alpha(hex: string, a: number) {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!m) return hex;
	const n = parseInt(m[1], 16);
	return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export function StickReadout({ stick }: { stick: 0 | 1 }) {
	useLive();
	const v = bs.stickView(stick);
	const pct = (n: number) => `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n * 100))}`;
	// 傾き = 実際にどれだけ倒しているか。出力ではなく較正後の生値から測る。
	// 出力から測ると、対角スケールで四角くした斜め方向は X と Y が両方 100% まで届き
	// √2 倍になるので、端まで倒す前に 100% で頭打ちになってしまう
	const tilt = v.nx !== null && v.ny !== null ? Math.hypot(v.nx, v.ny) : Math.hypot(v.ox, v.oy);
	const mag = Math.min(1, tilt);
	// 角度は出力の向き (角度補正・スナップの結果を見るため)。画面座標 (y 下向き) -> 上 = 0°、時計回り
	const outMag = Math.hypot(v.ox, v.oy);
	const ang = outMag < 0.02 ? null : ((Math.atan2(v.ox, -v.oy) * 180 / Math.PI) + 360) % 360;
	return (
		<div className="readout">
			<div><span>X</span><b>{pct(v.ox)}</b><i>%</i></div>
			<div><span>Y</span><b>{pct(-v.oy)}</b><i>%</i></div>
			<div><span>角度</span><b>{ang === null ? '—' : ang.toFixed(0)}</b><i>°</i></div>
			<div><span>傾き</span><b>{Math.round(mag * 100)}</b><i>%</i></div>
			<small className="mono">raw {v.rawX ?? '-----'} / {v.rawY ?? '-----'}</small>
		</div>
	);
}

export function StickCanvas({ stick, size, showVals = true }: {
	stick: 0 | 1; size: number; showVals?: boolean;
}) {
	useLive();
	useConfig();
	const ref = useRef<HTMLCanvasElement>(null);
	const trail = useRef<[number, number][]>([]);
	const view = bs.stickView(stick);

	useEffect(() => {
		const cv = ref.current;
		if (!cv) return;
		const dpr = window.devicePixelRatio || 1;
		if (cv.width !== Math.round(size * dpr)) { cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr); }
		const ctx = cv.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const c = theme();
		const W = size, cx = W / 2, cy = W / 2, R = W / 2 - 10;
		ctx.clearRect(0, 0, W, W);

		// 背景ディスク
		const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
		g.addColorStop(0, alpha(c.accent, 0.07));
		g.addColorStop(1, alpha(c.accent, 0.0));
		ctx.fillStyle = c.bg;
		ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = g;
		ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

		// グリッド
		ctx.strokeStyle = c.grid; ctx.lineWidth = 1;
		for (const r of [0.25, 0.5, 0.75]) { ctx.beginPath(); ctx.arc(cx, cy, R * r, 0, Math.PI * 2); ctx.stroke(); }
		ctx.beginPath();
		ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R);
		ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
		ctx.stroke();
		// 外周と 45° 目盛り
		ctx.strokeStyle = c.ring; ctx.lineWidth = 1.5;
		ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * Math.PI * 2;
			const len = i % 2 === 0 ? 7 : 4;
			ctx.beginPath();
			ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
			ctx.lineTo(cx + Math.cos(a) * (R + len), cy + Math.sin(a) * (R + len));
			ctx.stroke();
		}

		// 内側デッドゾーン (出力 0 の帯)
		const ix = bs.getVal(stick, SP.innerX) / 100;
		const iy = bs.getVal(stick, SP.innerY) / 100;
		ctx.save();
		ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
		ctx.fillStyle = alpha(c.err, 0.12);
		if (ix > 0) ctx.fillRect(cx - ix * R, cy - R, 2 * ix * R, 2 * R);
		if (iy > 0) ctx.fillRect(cx - R, cy - iy * R, 2 * R, 2 * iy * R);
		// 外側デッドゾーン (ここで最大)
		const odx = bs.getVal(stick, SP.outerX) / 100;
		const ody = bs.getVal(stick, SP.outerY) / 100;
		ctx.strokeStyle = alpha(c.accent, 0.45); ctx.lineWidth = 1;
		ctx.setLineDash([3, 4]);
		if (odx > 0 && odx < 1) {
			ctx.beginPath();
			ctx.moveTo(cx - odx * R, cy - R); ctx.lineTo(cx - odx * R, cy + R);
			ctx.moveTo(cx + odx * R, cy - R); ctx.lineTo(cx + odx * R, cy + R);
			ctx.stroke();
		}
		if (ody > 0 && ody < 1) {
			ctx.beginPath();
			ctx.moveTo(cx - R, cy - ody * R); ctx.lineTo(cx + R, cy - ody * R);
			ctx.moveTo(cx - R, cy + ody * R); ctx.lineTo(cx + R, cy + ody * R);
			ctx.stroke();
		}
		ctx.restore();
		ctx.setLineDash([]);

		// 対角スケール境界: r(θ) = min(単位正方形, 半径 1+0.4142*d/100 の楕円)
		const dx = bs.getVal(stick, SP.diagScaleX);
		const dy = bs.getVal(stick, SP.diagScaleY);
		if (dx > 0 || dy > 0) {
			const ex = 1 + 0.4142 * dx / 100;
			const ey = 1 + 0.4142 * dy / 100;
			ctx.strokeStyle = alpha(c.warn, 0.8); ctx.lineWidth = 1.5;
			ctx.setLineDash([5, 4]);
			ctx.beginPath();
			for (let i = 0; i <= 128; i++) {
				const th = (i / 128) * Math.PI * 2;
				const co = Math.cos(th), s = Math.sin(th);
				const rSquare = 1 / Math.max(Math.abs(co), Math.abs(s));
				const rEllipse = (ex * ey) / Math.sqrt((ey * co) ** 2 + (ex * s) ** 2);
				const r = Math.min(rSquare, rEllipse) * R;
				if (i === 0) ctx.moveTo(cx + r * co, cy + r * s);
				else ctx.lineTo(cx + r * co, cy + r * s);
			}
			ctx.closePath();
			ctx.stroke();
			ctx.setLineDash([]);
		}

		const ox = cx + view.ox * R, oy = cy + view.oy * R;

		// 生値: ファームと同じ方向スケールを適用して表示 (fx>=0→右, fy>=0→上の定義)
		if (view.nx !== null && view.ny !== null) {
			const sx = view.nx * scalePct(view.nx >= 0
				? bs.getVal(stick, SP.scaleRight) : bs.getVal(stick, SP.scaleLeft));
			const sy = view.ny * scalePct(view.ny >= 0
				? bs.getVal(stick, SP.scaleUp) : bs.getVal(stick, SP.scaleDown));
			const lim = (W / 2 - 3) / R;
			const px = cx + Math.max(-lim, Math.min(lim, sx)) * R;
			const py = cy + Math.max(-lim, Math.min(lim, sy)) * R;
			// 生値 -> 出力 のずれを線で示す
			ctx.strokeStyle = alpha(c.muted, 0.5); ctx.lineWidth = 1;
			ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ox, oy); ctx.stroke();
			ctx.fillStyle = c.bg; ctx.strokeStyle = c.muted; ctx.lineWidth = 1.5;
			ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
		}

		// 出力の軌跡
		const tr = trail.current;
		tr.push([ox, oy]);
		if (tr.length > TRAIL) tr.shift();
		ctx.lineCap = 'round';
		for (let i = 1; i < tr.length; i++) {
			ctx.strokeStyle = alpha(c.accent, (i / tr.length) * 0.55);
			ctx.lineWidth = 1 + (i / tr.length) * 2.5;
			ctx.beginPath(); ctx.moveTo(tr[i - 1][0], tr[i - 1][1]); ctx.lineTo(tr[i][0], tr[i][1]); ctx.stroke();
		}

		// 出力 (光彩付き)
		const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, 16);
		glow.addColorStop(0, alpha(c.accent, 0.45));
		glow.addColorStop(1, alpha(c.accent, 0));
		ctx.fillStyle = glow;
		ctx.beginPath(); ctx.arc(ox, oy, 16, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = c.accent;
		ctx.beginPath(); ctx.arc(ox, oy, 6, 0, Math.PI * 2); ctx.fill();
		ctx.fillStyle = 'rgba(255,255,255,.85)';
		ctx.beginPath(); ctx.arc(ox, oy, 2, 0, Math.PI * 2); ctx.fill();
	});

	return (
		<div className="stickCanvas">
			<canvas ref={ref} style={{ width: size, height: size }} />
			{showVals && <StickReadout stick={stick} />}
		</div>
	);
}
