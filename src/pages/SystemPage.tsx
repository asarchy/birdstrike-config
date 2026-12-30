import { useState, type ReactNode } from 'react';
import { bs, useConfig, useLive, GP } from '../birdstrike';
import { SliderRow, NumberRow, CheckRow, ConfirmButton } from '../components/Controls';

// 一覧にないモードが設定されていても、選択欄に今の値を出す
function ModeOptions({ value }: { value: number }) {
	const known = value === -1 || bs.inputModes.some(([v]) => v === value);
	return (
		<>
			{!known && <option value={value}>{bs.modeLabel(value)}</option>}
			{bs.inputModes.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
		</>
	);
}

function InputModeCard() {
	useConfig();
	const [sel, setSel] = useState<number | null>(null);
	const current = bs.inputMode;
	const value = sel ?? current;
	return (
		<div className="card">
			<h3>入力モード</h3>
			<div className="row">
				<label>現在: {bs.modeLabel(current)}</label>
				<select value={value} onChange={(e) => setSel(+e.target.value)}>
					<ModeOptions value={current} />
				</select>
				<button className="warn" disabled={value === current}
					onClick={() => bs.setInputMode(value)}>
					適用して再起動
				</button>
			</div>
		</div>
	);
}

// 電源オン時に接続先を見分けてモードを選ぶ (ch v7+)
function AutoModeCard() {
	useConfig();
	if (!bs.hasAutoMode) return null;
	return (
		<div className="card">
			<h3>接続先の自動判別</h3>
			<CheckRow t={2} id={GP.autoInputMode} label="自動で切り替える" />
			<div className="row">
				<label>現在の接続先</label>
				<ConfirmButton onConfirm={() => bs.reboot(3)} confirmText="もう一度押して再起動">判別し直す</ConfirmButton>
			</div>
		</div>
	);
}

const FACE_BUTTONS: { id: number; name: string; cls: string; shape: ReactNode }[] = [
	{ id: GP.comboModeB1, name: '×', cls: 'cross', shape: <path d="M6 6l12 12M18 6L6 18" /> },
	{ id: GP.comboModeB2, name: '○', cls: 'circle', shape: <circle cx="12" cy="12" r="7" /> },
	{ id: GP.comboModeB3, name: '□', cls: 'square', shape: <rect x="5.5" y="5.5" width="13" height="13" /> },
	{ id: GP.comboModeB4, name: '△', cls: 'triangle', shape: <path d="M12 4.5l7.5 13h-15z" /> },
];

// Share+Options+ボタン長押しのモード切替コンボ割り当て (ch v3+)
function ModeComboCard() {
	useConfig();
	if (bs.protocolVersion < 3) return null;
	return (
		<div className="card">
			<div className="comboHead">
				<h3>モード切り替えボタン</h3>
				<span><kbd>Share</kbd> + <kbd>Options</kbd> + ボタンを 4 秒長押し</span>
			</div>
			<div className="comboGrid">
				{FACE_BUTTONS.map(({ id, name, cls, shape }) => {
					const v = bs.getVal(2, id);
					return (
						<label className={`combo ${cls}`} key={id}>
							<svg viewBox="0 0 24 24" aria-hidden="true">{shape}</svg>
							<select aria-label={`${name} ボタンのモード`} value={v}
								className={v !== bs.savedVal(2, id) ? 'dirty' : ''}
								onChange={(e) => bs.setParam(2, id, 0, +e.target.value)}>
								<option value={-1}>無効</option>
								<ModeOptions value={v} />
							</select>
						</label>
					);
				})}
			</div>
		</div>
	);
}

function AdsDiagCard() {
	useLive();
	const d = bs.live.diag;
	const yn = (v: boolean) => (v ? 'OK' : 'NG');
	return (
		<div className="card">
			<h3>ADC 診断 (ADS8332)</h3>
			{!d.present ? (
				<div className="note">診断情報がありません。</div>
			) : (
				<div className="vals">
					{`link:${yn(d.linkOk)}  scan:${yn(d.scanCompleted)}  rawValid:${yn(bs.live.valid)}\n`}
					{`CS:GPIO${d.probedCs}  SPI mode:${d.probedMode}  hwCS:${d.hwCs ? 1 : 0}  stitch:${d.stitch ? 1 : 0}\n`}
					{`ch: ${bs.live.ch.join(' ')}`}
				</div>
			)}
		</div>
	);
}

function LightbarColorRow() {
	useConfig();
	const value = '#' + (bs.getVal(2, GP.lightbarColor) & 0xffffff).toString(16).padStart(6, '0');
	return (
		<div className="row">
			<label>色（待機時）</label>
			<input type="color" value={value}
				onChange={(e) => bs.setParam(2, GP.lightbarColor, 0, parseInt(e.target.value.slice(1), 16))} />
		</div>
	);
}

export function SystemPage() {
	useConfig();
	return (
		<div>
			<InputModeCard />
			<AutoModeCard />
			<ModeComboCard />
			{/* ライトバー・アナログボタン・ADC はパッド基板の実装。コンバーターには
			    無いので出さない（設定できてしまうと誤解を招く） */}
			{!bs.isConverter && <>
			<div className="card">
				<h3>ライトバー</h3>
				<CheckRow t={2} id={GP.lightbarEnabled} label="有効" />
				<SliderRow t={2} id={GP.lightbarBrightness} label="輝度" min={0} max={255} />
				<LightbarColorRow />
			</div>
			<div className="card">
				<h3>アナログボタン閾値</h3>
				<NumberRow t={2} id={GP.psThreshold} label="PSボタン閾値 (raw)" min={0} max={65535} />
				<CheckRow t={2} id={GP.psActiveHigh} label="PSボタン アクティブHigh" />
				<NumberRow t={2} id={GP.l3Threshold} label="L3閾値 (raw)" min={0} max={65535} />
				<CheckRow t={2} id={GP.l3ActiveHigh} label="L3 アクティブHigh" />
				<NumberRow t={2} id={GP.r3Threshold} label="R3閾値 (raw)" min={0} max={65535} />
				<CheckRow t={2} id={GP.r3ActiveHigh} label="R3 アクティブHigh" />
			</div>
			</>}
			<div className="card">
				<h3>再起動とファームウェア更新</h3>
				<div className="row">
					<label>再起動</label>
					<div className="btnRow">
						<ConfirmButton onConfirm={() => bs.reboot(0)} confirmText="もう一度押して再起動">通常</ConfirmButton>
						<ConfirmButton onConfirm={() => bs.reboot(2)} confirmText="もう一度押して再起動">webconfig</ConfirmButton>
						<ConfirmButton className="warn" onConfirm={() => bs.reboot(1)} confirmText="もう一度押して再起動">
							BOOTSEL（ファーム更新）
						</ConfirmButton>
					</div>
				</div>
				{bs.dirtyCount() > 0 && (
					<div className="note" style={{ color: 'var(--warn)' }}>
						再起動すると、未保存の変更は失われます。
					</div>
				)}
			</div>
			{!bs.isConverter && (
				<details className="advanced">
					<summary>開発者向け: ADC 診断</summary>
					<AdsDiagCard />
				</details>
			)}
		</div>
	);
}
