// キャリブレーション: スティックの個体差を測って補正する作業をまとめた画面。
// パッドは ADC の範囲と 8 方向の角度、コンバーターはゲート形状を測る。
import { bs, useConfig } from '../birdstrike';
import { StickCanvas } from '../components/StickCanvas';
import { GatePage } from './GatePage';
import {
	useStickChoice, StickSwitch, CalibrationWizard, AngleCalWizard, CalibrationRawCard,
} from './StickPage';

export function CalibrationPage() {
	useConfig();
	const [stick, setStick] = useStickChoice();

	// コンバーターはスティックの値が接続先のコントローラーから来るので、ゲート較正だけ
	if (bs.isConverter) return <GatePage />;

	return (
		<>
			<StickSwitch stick={stick} onChange={setStick} copy={false} />
			<div className="stickWrap">
				<div className="stickContent" key={stick}>
					<ol className="calFlow">
						<li><b>範囲</b>中央と倒し切った位置を測り、スティックの可動範囲を合わせます。</li>
						{bs.hasV5 && <li><b>角度</b>8 方向に倒して、斜めや上下左右がずれないよう角度を補正します。</li>}
						<li><b>保存</b>ライブビューで確認して「本体に保存」を押します。</li>
					</ol>
					<CalibrationWizard t={stick} />
					{bs.hasV5 && <AngleCalWizard t={stick} />}
					<details className="advanced">
						<summary>手動で調整する（raw 16bit 値）</summary>
						<CalibrationRawCard t={stick} />
					</details>
				</div>
				<aside className="stickSide">
					<div className="card">
						<h3>ライブ（{stick === 0 ? '左' : '右'}）</h3>
						<StickCanvas stick={stick} size={180} />
					</div>
				</aside>
			</div>
		</>
	);
}
