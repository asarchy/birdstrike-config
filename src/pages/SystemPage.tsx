import { useState } from 'react';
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
			<div className="note">
				適用すると設定を保存して再起動します。USB が一度切断され、新しいモードで再列挙されます。
				再列挙のあとで「接続」し直せば、ツールを続けて使えます。
				モードごとに別の USB 機器として扱われるので、初めて使うモードではデバイスを選び直してください。
				<b>例外: PS5 モードは設定チャンネルを持たず、ツールから接続できません。</b>
				戻すには Share+Options+ボタン のモード切替コンボを使ってください。
				スティック設定は全モード共通なので、ほかのモードで調整して保存し、PS5 モードで使うのが基本の流れです。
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
			<CheckRow t={2} id={GP.autoInputMode} label="つないだときに自動で切り替える" />
			<div className="row">
				<label>今の接続先</label>
				<ConfirmButton onConfirm={() => bs.reboot(3)} confirmText="もう一度押して再起動">判別し直す</ConfirmButton>
			</div>
			<div className="note">
				PC は XInput、PS5 / PS4 は PS5 モード（ドングルがなければ PS4）、PS3 は PS3、Switch は Switch モードになります。
				見分けられないときは前回のモードで起動します。接続が使えるまで数秒長くかかります。
				モードのボタンを押しながらつなぐと、判別せずにそのモードで起動します。
				つなぎ直すたびに判別するので、PC で XInput 以外を使い続けるときはオフにしてください。
				オン・オフを変えたら「本体に保存」を押してください。
			</div>
		</div>
	);
}

// Share+Options+ボタン長押しのモード切替コンボ割り当て (ch v3+)
function ModeComboCard() {
	useConfig();
	if (bs.protocolVersion < 3) return null;
	const rows: [string, number][] = [
		['× (クロス)', GP.comboModeB1],
		['〇 (サークル)', GP.comboModeB2],
		['□ (スクエア)', GP.comboModeB3],
		['△ (トライアングル)', GP.comboModeB4],
	];
	return (
		<div className="card">
			<h3>{bs.sharedModeTable ? 'ボタンごとのモード' : 'モード切替コンボ（Share + Options + ボタン 長押し）'}</h3>
			{rows.map(([label, id]) => (
				<div className="row" key={id}>
					<label>{label}</label>
					<select value={bs.getVal(2, id)}
						onChange={(e) => bs.setParam(2, id, 0, +e.target.value)}>
						<option value={-1}>無効</option>
						<ModeOptions value={bs.getVal(2, id)} />
					</select>
				</div>
			))}
			<div className="note">
				ボタンを離した状態から Share+Options+対象ボタン を4秒間押し続けると、
				割り当てたモードを保存して再起動します。
				{bs.sharedModeTable && 'ボタンを押したまま USB をつないでも、同じモードで起動します。'}
				割り当てを変えたら「本体に保存」を押してください。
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
				<div className="note">診断情報がありません（ファームが古いか、アドオンが初期化されていません）。</div>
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
				<h3>再起動・ファームウェア更新</h3>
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
						未保存の変更があります。保存せずに再起動すると失われます。
					</div>
				)}
				<div className="note">
					BOOTSEL では RPI-RP2 ドライブとしてマウントされ、UF2 をドロップしてファームウェアを更新できます。
					押し間違いを防ぐため、ボタンは 2 回押すと実行されます。
				</div>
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
