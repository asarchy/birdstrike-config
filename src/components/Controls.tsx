// 汎用パラメータコントロール: 値はストア (bs) が持ち、変更は即デバイスへ送信
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { bs, useConfig } from '../birdstrike';

interface RowProps {
	t: number;
	id: number;
	label: string;
}

const fmt = (v: number) => String(Math.round(v * 1000) / 1000);

// 数値入力: 入力中は下書きを保持し、Enter / フォーカスアウトで確定する。
// (1 文字ごとに範囲へ丸めると「120」を打つ途中の「1」が最小値に化けて入力できない)
export function NumInput({ value, onCommit, min, max, step = 1, width, className }: {
	value: number; onCommit: (v: number) => void;
	min?: number; max?: number; step?: number; width?: number; className?: string;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	const ref = useRef<HTMLInputElement>(null);
	const apply = (text: string) => {
		const n = parseFloat(text);
		if (!Number.isFinite(n)) return;
		let v = n;
		if (min !== undefined) v = Math.max(min, v);
		if (max !== undefined) v = Math.min(max, v);
		if (v !== value) onCommit(v);
	};
	const commit = () => {
		if (draft === null) return;
		setDraft(null);
		apply(draft);
	};
	const invalid = draft !== null && draft.trim() !== '' && (() => {
		const n = parseFloat(draft);
		return !Number.isFinite(n) || (min !== undefined && n < min) || (max !== undefined && n > max);
	})();
	return (
		<input ref={ref} type="number" min={min} max={max} step={step}
			className={`${className ?? ''} ${invalid ? 'invalid' : ''}`}
			style={width ? { width } : undefined}
			title={min !== undefined && max !== undefined ? `${min} 〜 ${max}` : undefined}
			value={draft ?? fmt(value)}
			onChange={(e) => {
				// スピンボタン / ホイールの操作は即反映、キー入力は下書き
				const it = (e.nativeEvent as InputEvent).inputType ?? '';
				const typing = /^(insert(?!ReplacementText)|delete|history)/.test(it);
				if (typing) setDraft(e.target.value);
				else { setDraft(null); apply(e.target.value); }
			}}
			onBlur={commit}
			onKeyDown={(e) => {
				if (e.key === 'Enter') commit();
				if (e.key === 'Escape') { setDraft(null); ref.current?.blur(); }
			}} />
	);
}

// 未保存マーカー付きラベル + 元に戻すボタン
function RowLabel({ t, id, idx = 0, count = 1, label, format }: {
	t: number; id: number; idx?: number; count?: number; label: ReactNode;
	format?: (v: number) => string;
}) {
	let dirty = false;
	for (let i = idx; i < idx + count; i++) if (bs.isDirty(t, id, i)) dirty = true;
	const saved = bs.savedVal(t, id, idx);
	return (
		<label className={dirty ? 'dirty' : ''}>
			<span className="labelText">{label}</span>
			{dirty && (
				<button type="button" className="revert"
					title={count === 1 ? `保存済みの値 ${format ? format(saved) : fmt(saved)} に戻す` : '保存済みの値に戻す'}
					onClick={() => bs.revert(t, id, idx, count)}>↺</button>
			)}
		</label>
	);
}

export function Row({ children, label }: { children: ReactNode; label?: ReactNode }) {
	return (
		<div className="row">
			<label>{label}</label>
			{children}
		</div>
	);
}

export function SliderRow({ t, id, label, min, max, scale = 1, step = 1, unit }:
	RowProps & { min: number; max: number; scale?: number; step?: number; unit?: string }) {
	useConfig();
	const value = bs.getVal(t, id) / scale;
	const commit = (v: number) => {
		v = Math.max(min, Math.min(max, v || 0));
		bs.setParam(t, id, 0, v * scale);
	};
	return (
		<div className="row">
			<RowLabel t={t} id={id} label={label} format={(v) => fmt(v / scale)} />
			<input type="range" min={min} max={max} step={step} value={value}
				onChange={(e) => commit(+e.target.value)}
				onDoubleClick={() => bs.revert(t, id)} />
			<NumInput min={min} max={max} step={step} value={value} onCommit={commit} />
			{unit && <span className="unit">{unit}</span>}
		</div>
	);
}

export function NumberRow({ t, id, label, min, max, scale = 1, step = 1 }:
	RowProps & { min: number; max: number; scale?: number; step?: number }) {
	useConfig();
	return (
		<div className="row">
			<RowLabel t={t} id={id} label={label} format={(v) => fmt(v / scale)} />
			<NumInput min={min} max={max} step={step} value={bs.getVal(t, id) / scale}
				onCommit={(v) => bs.setParam(t, id, 0, Math.round(v * scale))} />
		</div>
	);
}

export function CheckRow({ t, id, label }: RowProps) {
	useConfig();
	return (
		<div className="row">
			<RowLabel t={t} id={id} label={label} format={(v) => (v ? 'オン' : 'オフ')} />
			<label className="switch">
				<input type="checkbox" checked={!!bs.getVal(t, id)}
					onChange={(e) => bs.setParam(t, id, 0, e.target.checked ? 1 : 0)} />
				<span className="track" />
			</label>
		</div>
	);
}

export function SelectRow({ t, id, label, options }:
	RowProps & { options: [number, string][] }) {
	useConfig();
	const textOf = (v: number) => options.find(([o]) => o === v)?.[1] ?? fmt(v);
	return (
		<div className="row">
			<RowLabel t={t} id={id} label={label} format={textOf} />
			<select value={bs.getVal(t, id)}
				onChange={(e) => bs.setParam(t, id, 0, +e.target.value)}>
				{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
			</select>
		</div>
	);
}

// 配列パラメータの 1 セル (未保存ならハイライト)
export function CellInput({ t, id, idx, scale = 1, step = 1, min, max }: {
	t: number; id: number; idx: number; scale?: number; step?: number; min?: number; max?: number;
}) {
	return (
		<NumInput step={step} min={min} max={max} value={bs.getVal(t, id, idx) / scale}
			className={bs.isDirty(t, id, idx) ? 'dirty' : ''}
			onCommit={(v) => bs.setParam(t, id, idx, Math.round(v * scale))} />
	);
}

// X/Y ペア配列 + ポイント数スライダー (感度カーブ / RC 速度カーブ用)
// base: 配列の先頭 index (カーブ枠のオフセット), countIdx: ポイント数の index,
// scale: 保存値 / 表示値 (0.1% 単位なら 10), step: 入力の刻み
export function PointsTable({ t, idX, idY, idCount, maxPts, countLabel, xLabel, yLabel,
	base = 0, countIdx = 0, scale = 1, step = 1 }: {
	t: number; idX: number; idY: number; idCount: number; maxPts: number;
	countLabel: string; xLabel: string; yLabel: string;
	base?: number; countIdx?: number; scale?: number; step?: number;
}) {
	useConfig();
	const count = Math.min(bs.getVal(t, idCount, countIdx) || 1, maxPts);
	let anyDirty = bs.isDirty(t, idCount, countIdx);
	for (let i = 0; i < maxPts; i++)
		if (bs.isDirty(t, idX, base + i) || bs.isDirty(t, idY, base + i)) anyDirty = true;
	const revertAll = () => {
		bs.revert(t, idCount, countIdx);
		bs.revert(t, idX, base, maxPts);
		bs.revert(t, idY, base, maxPts);
	};
	return (
		<div>
			<div className="row">
				<RowLabel t={t} id={idCount} idx={countIdx} label={countLabel} />
				<input type="range" min={1} max={maxPts} step={1} value={count}
					onChange={(e) => bs.setParam(t, idCount, countIdx, +e.target.value)} />
				<span className="count">{count}</span>
			</div>
			<table className="pts">
				<thead>
					<tr><th>#</th><th>{xLabel}</th><th>{yLabel}</th></tr>
				</thead>
				<tbody>
					{Array.from({ length: count }, (_, i) => (
						<tr key={i}>
							<td className="dim">{i + 1}</td>
							<td><CellInput t={t} id={idX} idx={base + i} scale={scale} step={step} /></td>
							<td><CellInput t={t} id={idY} idx={base + i} scale={scale} step={step} /></td>
						</tr>
					))}
				</tbody>
			</table>
			{anyDirty && (
				<div className="btnRow" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
					<button className="small" onClick={revertAll}>↺ 表を保存済みの値に戻す</button>
				</div>
			)}
		</div>
	);
}

// 2 段階確認ボタン: 1 回目で「本当に?」に変わり、3 秒以内にもう一度押すと実行
export function ConfirmButton({ children, confirmText, onConfirm, className = '', disabled }: {
	children: ReactNode; confirmText: ReactNode; onConfirm: () => void;
	className?: string; disabled?: boolean;
}) {
	const [armed, setArmed] = useState(false);
	useEffect(() => {
		if (!armed) return;
		const id = setTimeout(() => setArmed(false), 3000);
		return () => clearTimeout(id);
	}, [armed]);
	return (
		<button className={`${className} ${armed ? 'armed' : ''}`} disabled={disabled}
			onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}
			onBlur={() => setArmed(false)}>
			{armed ? confirmText : children}
		</button>
	);
}
