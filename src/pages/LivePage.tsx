import { bs, useLive } from '../birdstrike';
import { StickCanvas } from '../components/StickCanvas';

function TriggerBar({ label, value }: { label: string; value: number }) {
	const pct = Math.round((value / 255) * 100);
	return (
		<div className="trig">
			<div className="trigHead">
				<span className="trigName">{label}</span>
				<span className="trigVal"><b>{pct}</b>%<small className="mono">{value}</small></span>
			</div>
			<div className="trigBar"><div className="trigFill" style={{ width: `${pct}%` }} /></div>
		</div>
	);
}

function Legend() {
	return (
		<div className="legend">
			<span><i className="sw out" />出力</span>
			<span><i className="sw raw" />生値（補正前）</span>
			<span><i className="sw dz" />内側デッドゾーン</span>
			<span><i className="sw outer" />外側デッドゾーン</span>
			<span><i className="sw diag" />到達範囲（対角スケール）</span>
		</div>
	);
}

export function LivePage() {
	useLive();
	return (
		<div className="live">
			<div className="liveGrid">
				{([0, 1] as const).map((s) => (
					<div key={s} className="card liveCard">
						<div className="liveHead">
							<span className="segKey on">{s === 0 ? 'L' : 'R'}</span>
							<h3>{s === 0 ? '左スティック' : '右スティック'}</h3>
						</div>
						<StickCanvas stick={s} size={260} />
					</div>
				))}
			</div>
			<div className="card trigCard">
				<TriggerBar label="L2" value={bs.live.lt} />
				<TriggerBar label="R2" value={bs.live.rt} />
			</div>
			<Legend />
		</div>
	);
}
