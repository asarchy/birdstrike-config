// 未接続時の画面: 許可済みデバイスの一覧と、初めての人向けの接続手順
import { bs, useConfig } from '../birdstrike';
import { Icon } from './Icons';

const hex4 = (v: number) => v.toString(16).toUpperCase().padStart(4, '0');

// スティックのゲート図: 8 方向へ倒しては戻る軌跡 (r = |sin 4θ| のローズ曲線) を点がなぞる
const GATE_R = 78;
const ROSE = (() => {
	const pts: string[] = [];
	for (let i = 0; i <= 480; i++) {
		const th = (i / 480) * Math.PI * 2;
		const r = GATE_R * 0.9 * Math.abs(Math.sin(4 * th));
		pts.push(`${(r * Math.sin(th)).toFixed(2)},${(-r * Math.cos(th)).toFixed(2)}`);
	}
	return 'M' + pts.join('L');
})();
// 外周ゲート (8 角形、角を少し丸めた見た目は stroke-linejoin で)
const OCTA = Array.from({ length: 8 }, (_, i) => {
	const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
	return `${(GATE_R * Math.sin(a)).toFixed(2)},${(-GATE_R * Math.cos(a)).toFixed(2)}`;
}).join(' ');

function GateArt() {
	return (
		<svg className="gateArt" viewBox="-110 -110 220 220" aria-hidden="true">
			<defs>
				<radialGradient id="gaGlow">
					<stop offset="0" stopColor="var(--accent)" stopOpacity=".22" />
					<stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
				</radialGradient>
				<filter id="gaBlur"><feGaussianBlur stdDeviation="3" /></filter>
			</defs>
			<circle r="108" fill="url(#gaGlow)" />
			<g fill="none" stroke="var(--border2)" strokeWidth="1">
				<circle r={GATE_R + 14} strokeDasharray="2 5" />
				<line x1={-GATE_R} x2={GATE_R} y1="0" y2="0" />
				<line y1={-GATE_R} y2={GATE_R} x1="0" x2="0" />
				<circle r={GATE_R * 0.12} />
			</g>
			<polygon points={OCTA} fill="var(--accent-soft)" stroke="var(--accent)" strokeOpacity=".55"
				strokeWidth="1.5" strokeLinejoin="round" />
			<path d={ROSE} fill="none" stroke="var(--accent)" strokeOpacity=".07" strokeWidth="1" />
			<g>
				<circle r="9" fill="var(--accent)" opacity=".5" filter="url(#gaBlur)" />
				<circle r="5" fill="var(--accent)" />
				<animateMotion dur="9s" repeatCount="indefinite" path={ROSE} />
			</g>
		</svg>
	);
}

export function ConnectScreen() {
	useConfig();
	const hid = !!navigator.hid;
	const known = bs.knownDevices;
	return (
		<div className="connect">
			<div className="connectHero">
				<GateArt />
				<h2>コントローラーを接続</h2>
				<p className="lead">
					USB でつなぎ、下のボタンを押してください。
				</p>
			</div>

			{!hid && (
				<div className="callout err">
					<strong>このブラウザでは使えません</strong>
					<span>パソコン版の Chrome か Edge で開いてください。</span>
				</div>
			)}

			{hid && known.length > 0 && (
				<div className="deviceList">
					<div className="sectionLabel">以前に許可したデバイス</div>
					{known.map((d, i) => (
						<button key={i} className="deviceCard" disabled={bs.connecting}
							onClick={() => bs.connect(d)}>
							<span className="deviceIcon"><Icon.pad /></span>
							<span className="deviceText">
								<strong>{d.productName || 'BirdStrike'}</strong>
								<small className="mono">VID {hex4(d.vendorId)} · PID {hex4(d.productId)}</small>
							</span>
							<span className="deviceGo">接続 →</span>
						</button>
					))}
				</div>
			)}

			{hid && (
				<button className="primary big" disabled={bs.connecting} onClick={() => bs.connect()}>
					<Icon.link /> {bs.connecting ? '接続中…' : known.length ? '別のデバイスを選ぶ' : 'デバイスを選んで接続'}
				</button>
			)}

			<div className="connectGrid">
				<div className="card">
					<h3>接続のしかた</h3>
					<ol className="howto">
						<li>コントローラーを USB でパソコンにつなぎます。</li>
						<li>「デバイスを選んで接続」を押します。</li>
						<li><b>BirdStrike</b> を選びます。モードによっては別の名前で表示されます。</li>
					</ol>
				</div>
				<div className="card">
					<h3>うまくいかないとき</h3>
					<ul className="tips">
						<li>一覧に出ないときは、データ通信に対応したケーブルか別の USB ポートを試してください。</li>
						<li>更新やモード変更のあとは、デバイスを選び直してください。</li>
						<li>PS5 モードでは接続できません。Share + Options + × などで別のモードに切り替えてください。</li>
						<li>使えない機能があるときは、左の「ファームウェア」から更新してください。</li>
					</ul>
				</div>
			</div>
		</div>
	);
}
