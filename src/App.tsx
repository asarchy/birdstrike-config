import { useEffect, useState, type ReactNode } from 'react';
import { bs, useConfig } from './birdstrike';
import { LivePage } from './pages/LivePage';
import { ScopePage } from './pages/ScopePage';
import { StickPage } from './pages/StickPage';
import { SystemPage } from './pages/SystemPage';
import { FirmwarePage } from './pages/FirmwarePage';
import { ControllerPage } from './pages/ControllerPage';
import { CalibrationPage } from './pages/CalibrationPage';
import { ConnectScreen } from './components/ConnectScreen';
import { ConfirmButton } from './components/Controls';
import { Icon } from './components/Icons';

type Page = 'live' | 'scope' | 'stick' | 'calib' | 'system' | 'controller' | 'firmware';

interface NavItem {
	page: Page; label: string; icon: () => ReactNode; desc: string;
	group?: string; converterOnly?: boolean; offline?: boolean; targets?: number[];
}

const NAV: NavItem[] = [
	{ page: 'live', label: 'ライブビュー', icon: Icon.live, group: 'モニター',
		desc: 'スティックとトリガーの今の状態を表示します。設定の効き方をその場で確認できます。' },
	{ page: 'scope', label: '波形ビュー', icon: Icon.wave,
		desc: '入力と出力の変化を時間に沿って表示します。フィルタの効き具合や遅れを見るのに使います。' },
	// コンバーター (スティックが USB ホスト側のコントローラーから来る基板) の
	// ときだけ意味がある画面。パッドに対しては出さない
	{ page: 'controller', label: 'コントローラー', icon: Icon.usb, group: 'コンバーター', converterOnly: true,
		desc: 'つないでいるコントローラーが正しく認識されているかを確認します。' },
	{ page: 'stick', label: 'スティック', icon: Icon.stickL, group: '設定', targets: [0, 1],
		desc: '感度・デッドゾーン・補正など、スティックの効き方を調整します。' },
	{ page: 'calib', label: 'キャリブレーション', icon: Icon.gate,
		desc: 'スティックの個体差を測って補正します。初めて使うとき、部品を交換したとき、まっすぐ倒しているのにずれるときに行います。' },
	{ page: 'system', label: 'システム', icon: Icon.gear, targets: [2],
		desc: '入力モードの切り替え、ライトバー、再起動など本体全体の設定です。' },
	// 書き込み中は本体が消えるので、未接続でも開ける
	{ page: 'firmware', label: 'ファームウェア', icon: Icon.chip, offline: true,
		desc: '更新履歴を見たり、好きなバージョンを入れたりできます。' },
];

type Theme = 'system' | 'dark' | 'light';
function useTheme(): [Theme, () => void] {
	const [theme, setTheme] = useState<Theme>(() => {
		try { return (localStorage.getItem('theme') as Theme) || 'system'; } catch { return 'system'; }
	});
	useEffect(() => {
		if (theme === 'system') document.documentElement.removeAttribute('data-theme');
		else document.documentElement.setAttribute('data-theme', theme);
		try { localStorage.setItem('theme', theme); } catch { /* 保存できなくても動く */ }
	}, [theme]);
	const next = () => setTheme((t) => (t === 'system' ? 'dark' : t === 'dark' ? 'light' : 'system'));
	return [theme, next];
}

function DeviceInfo() {
	const mode = bs.inputMode < 0 ? '不明' : bs.modeLabel(bs.inputMode);
	return (
		<dl className="devInfo">
			<dt>デバイス</dt><dd>{bs.deviceName || '—'}</dd>
			<dt>基板</dt><dd>{bs.isConverter ? 'コンバーター' : 'パッド'}</dd>
			<dt>入力モード</dt><dd>{mode}</dd>
			{bs.firmwareVersion && <><dt>ファーム</dt><dd title={bs.firmwareVersion}>{bs.firmwareVersion}</dd></>}
			<dt>設定ch</dt><dd>v{bs.protocolVersion}</dd>
		</dl>
	);
}

export function App() {
	useConfig();
	const [page, setPage] = useState<Page>('live');
	const [theme, nextTheme] = useTheme();
	const nav = NAV.filter((item) => !item.converterOnly || bs.isConverter);
	// 対象外の画面を開いたままコントローラーを持ち替えた場合に取り残されない
	const current = nav.some((i) => i.page === page) ? page : 'live';
	const info = nav.find((i) => i.page === current)!;
	const dirty = bs.connected ? bs.dirtyCount() : 0;

	// Ctrl+S で本体に保存
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
				e.preventDefault();
				if (bs.connected && bs.dirtyCount() > 0) bs.save();
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, []);

	const statusKind = bs.connecting ? 'busy' : bs.connected ? (bs.status.kind === 'err' ? 'err' : 'ok') : bs.status.kind === 'err' ? 'err' : '';

	return (
		<div className="app">
			<aside className="sidebar">
				<div className="brand">
					<span className="logo"><Icon.pad /></span>
					<span>Bird<b>Strike</b></span>
					<small>Config</small>
				</div>

				<nav className="nav">
					{nav.map((item) => {
						const n = bs.connected ? (item.targets ?? []).reduce((s, t) => s + bs.dirtyCountOf(t), 0) : 0;
						return (
							<div key={item.page} className="navEntry">
								{item.group && <div className="group">{item.group}</div>}
								<button className={current === item.page && (bs.connected || item.offline) ? 'active' : ''}
									disabled={!bs.connected && !item.offline}
									onClick={() => setPage(item.page)}>
									<item.icon />
									<span>{item.label}</span>
									{n > 0 && <span className="dot" title={`未保存の変更 ${n} 件`} />}
								</button>
							</div>
						);
					})}
				</nav>

				<div className="sideFoot">
					<div className={`conn ${statusKind}`}>
						<span className="led" />
						<span>{bs.connecting ? '接続中…' : bs.connected ? '接続中' : '未接続'}</span>
					</div>
					{bs.connected ? (
						<>
							<DeviceInfo />
							<div className="btnRow">
								<button className="ghost" onClick={() => bs.reload()} title="本体から設定を読み直す">
									<Icon.refresh /> 再読込
								</button>
								<button className="ghost" onClick={() => bs.disconnect()}>
									<Icon.unlink /> 切断
								</button>
							</div>
						</>
					) : (
						<button className="primary wide" disabled={bs.connecting || !navigator.hid}
							onClick={() => bs.connect()}>
							<Icon.link /> 接続
						</button>
					)}
					<button className="ghost themeBtn" onClick={nextTheme}
						title="表示テーマを切り替え (システム → ダーク → ライト)">
						{theme === 'light' ? <Icon.sun /> : theme === 'dark' ? <Icon.moon /> : <Icon.monitor />}
						テーマ: {theme === 'light' ? 'ライト' : theme === 'dark' ? 'ダーク' : '自動'}
					</button>
				</div>
			</aside>

			<main>
				{!bs.connected && !info.offline ? (
					<ConnectScreen />
				) : (
					<>
						<div className="pageHead">
							<h2>{info.label}</h2>
							<p>{info.desc}</p>
						</div>
						{bs.connected && bs.status.kind === 'err' && (
							<div className="callout err"><span>{bs.status.text}</span></div>
						)}
						<div className="pageBody">
							{current === 'live' && <LivePage />}
							{current === 'scope' && <ScopePage />}
							{current === 'controller' && <ControllerPage />}
							{current === 'calib' && <CalibrationPage />}
							{current === 'stick' && <StickPage />}
							{current === 'system' && <SystemPage />}
							{current === 'firmware' && <FirmwarePage />}
						</div>
					</>
				)}

				{bs.connected && (
					<div className={`saveBar ${dirty > 0 ? 'show' : ''}`} aria-hidden={dirty === 0}>
						<div className="saveText">
							<strong>未保存の変更が {dirty} 件あります</strong>
							<span>変更はすでに本体に反映されています。保存しないと、電源を切ったときに元に戻ります。</span>
						</div>
						<ConfirmButton className="ghost" onConfirm={() => bs.discard()}
							confirmText="もう一度押して破棄">
							<Icon.undo /> 変更を破棄
						</ConfirmButton>
						<button className="primary" onClick={() => bs.save()} title="Ctrl+S">
							<Icon.save /> 本体に保存
						</button>
					</div>
				)}
				{bs.connected && dirty === 0 && bs.status.kind === 'ok' && (
					<div className="toast" key={bs.status.text}>{bs.status.text}</div>
				)}
			</main>
		</div>
	);
}
