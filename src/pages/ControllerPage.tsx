// コンバーター専用: いまつないでいるコントローラーの素性を見る画面。
// 動かないときに「何が起きていないか」を切り分けられることが目的。
import { bs, useLive, useConfig, DRV } from '../birdstrike';

const hex4 = (v: number) => v.toString(16).toUpperCase().padStart(4, '0');

// ファーム GamepadUSBHostListener::HostDriver に対応
const DRIVERS: Record<number, string> = {
	[DRV.DS4]: 'DualShock 4',
	[DRV.DUALSENSE]: 'DualSense',
	[DRV.SWITCHPRO]: 'Switch Pro',
	[DRV.XBOX360]: 'Xbox 360 (XInput)',
	[DRV.STADIA]: 'Stadia',
	[DRV.DRIVINGFORCE]: 'Driving Force',
	[DRV.ULTRASTIK360]: 'Ultrastik 360',
	[DRV.GENERIC]: '汎用HID',
	[DRV.AUTH_DONGLE]: '認証ドングル',
	[DRV.BUSY]: '—',
	[DRV.NONE]: '—',
};

export function ControllerPage() {
	useLive();
	useConfig();
	const h = bs.host;

	// 分からないことを断定しない: それぞれ別の失敗として出し分ける
	let verdict: { kind: 'ok' | 'warn' | 'err'; title: string; body: string };
	if (!h.seen) {
		verdict = {
			kind: 'err',
			title: 'コントローラーが見つかりません',
			body: '接続とハブの給電を確認してください。',
		};
	} else if (h.driver === DRV.AUTH_DONGLE) {
		verdict = {
			kind: 'ok',
			title: '認証ドングルとして認識しています',
			body: '操作用のコントローラーは別のポートにつないでください。',
		};
	} else if (h.driver === DRV.BUSY) {
		verdict = {
			kind: 'warn',
			title: '別のコントローラーが使用中',
			body: '同時に使えるのは 1 台です。',
		};
	} else if (h.driver === DRV.NONE) {
		verdict = h.hid
			? {
				kind: 'err',
				title: '対応していないコントローラーです',
				body: 'ゲームパッドとして認識できません。',
			}
			: {
				kind: 'err',
				title: 'XInput として認識できません',
				body: 'Xbox One 系は未対応です。',
			};
	} else {
		verdict = {
			kind: 'ok',
			title: `${DRIVERS[h.driver] ?? '不明なドライバ'} として動作しています`,
			body: '「キャリブレーション」でゲートを測ってください。',
		};
	}

	return (
		<>
			<h2>コントローラー</h2>

			<div className={`card verdict ${verdict.kind}`}>
				<strong>{verdict.title}</strong>
				<p className="note">{verdict.body}</p>
			</div>

			<div className="card">
				<h3>接続情報</h3>
				<table className="kv">
					<tbody>
						<tr><th>USB スタックが認識</th><td>{h.seen ? 'はい' : 'いいえ'}</td></tr>
						<tr><th>接続経路</th><td>{h.seen ? (h.hid ? 'HID' : 'XInput (ベンダークラス)') : '—'}</td></tr>
						<tr><th>VID / PID</th>
							<td className="mono">{h.seen ? `${hex4(h.vid)} : ${hex4(h.pid)}` : '—'}</td></tr>
						<tr><th>ドライバ</th>
							<td>{DRIVERS[h.driver] ?? '—'} <span className="mono dim">(#{h.driver})</span></td></tr>
					</tbody>
				</table>
			</div>

			<div className="card">
				<h3>整形前の生値</h3>
				<table className="kv">
					<tbody>
						<tr><th>左スティック</th><td className="mono">{h.raw.lx} , {h.raw.ly}</td></tr>
						<tr><th>右スティック</th><td className="mono">{h.raw.rx} , {h.raw.ry}</td></tr>
					</tbody>
				</table>
			</div>
		</>
	);
}
