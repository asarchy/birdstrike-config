import { useEffect, useRef, useState, type ReactNode } from 'react';
import { bs, useConfig } from '../birdstrike';
import { fw, useFirmware, canWriteDrive, fileUrl, type Release } from '../firmware';
import { ConfirmButton } from '../components/Controls';
import { Icon } from '../components/Icons';

const day = (iso: string) => new Date(iso).toLocaleDateString('ja-JP');
const isCurrent = (r: Release) => bs.connected && bs.firmwareVersion === r.tag;

// リリースノートで使っている Markdown だけ: 見出し, 箇条書き (入れ子), 太字, コード, リンク
function inline(text: string): ReactNode[] {
	return text.split(/(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/).map((s, i) => {
		if (s.startsWith('**') && s.endsWith('**') && s.length > 4) return <b key={i}>{inline(s.slice(2, -2))}</b>;
		if (s.startsWith('`') && s.length > 2) return <code key={i}>{s.slice(1, -1)}</code>;
		const link = s.match(/^\[([^\]]+)\]\((.+)\)$/);
		if (link) return <a key={i} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>;
		return s;
	});
}

function Notes({ text }: { text: string }) {
	// ファイルの説明と署名は、この画面では要らない
	const lines = text.replace(/\r/g, '').split(/^## ファイル/m)[0].replace(/^🤖.*$/m, '').split('\n');
	return (
		<div className="relNotes">
			{lines.map((line, i) => {
				const head = line.match(/^(#{2,4}) (.*)/);
				if (head) return head[1].length === 2 ? <h4 key={i}>{inline(head[2])}</h4> : <h5 key={i}>{inline(head[2])}</h5>;
				const item = line.match(/^(\s*)[-*] (.*)/);
				if (item) return <div key={i} className={`li ${item[1] ? 'sub' : ''}`}>{inline(item[2])}</div>;
				return line.trim() ? <p key={i}>{inline(line)}</p> : null;
			})}
		</div>
	);
}

function InstallCard() {
	useConfig();
	useFirmware();
	const card = useRef<HTMLDivElement>(null);
	const r = fw.target;
	const active = !!r && fw.step !== 'idle';
	// 一覧の下のほうのボタンから始めても、手順が見えるようにする
	useEffect(() => {
		if (active) card.current?.scrollIntoView({ block: 'center' });
	}, [active]);
	if (!r || fw.step === 'idle') {
		return fw.error ? <div className="callout err"><span>{fw.error}</span></div> : null;
	}
	return (
		<div className="card installCard" ref={card}>
			<h3>{r.tag} のインストール</h3>
			{fw.step === 'preparing' && <p>ファイルを確認しています…</p>}
			{fw.step === 'drive' && (
				<>
					{canWriteDrive() && (
						<>
							<p>RPI-RP2 ドライブが表示されたら、下のボタンから選んでください。</p>
							<div className="btnRow">
								<button className="primary" onClick={() => fw.write()}>RPI-RP2 を選ぶ</button>
								<button className="ghost" onClick={() => fw.reset()}>やめる</button>
							</div>
						</>
					)}
					<details className="advanced" open={!canWriteDrive()}>
						<summary>手動で書き込む</summary>
						<ul className="tips">
							<li>
								<a href={fileUrl(r)} download>UF2 ファイル</a>を RPI-RP2 ドライブにコピーしたら、<button className="ghost" onClick={() => fw.written()}>コピーした</button> を押してください。
							</li>
							<li>ドライブが表示されないときは、Share + Options + ↑ を押しながら USB をつないでください。</li>
							<li>中止するときは、USB を抜き差ししてください。</li>
						</ul>
					</details>
				</>
			)}
			{fw.step === 'writing' && <p>書き込んでいます。USB を抜かないでください。</p>}
			{fw.step === 'reconnect' && (
				<>
					<p>書き込みました。接続し直してください。</p>
					<div className="btnRow">
						<button className="primary" disabled={bs.connecting} onClick={() => bs.connect()}>
							<Icon.link /> {bs.connecting ? '接続中…' : '接続'}
						</button>
						<button className="ghost" onClick={() => fw.reset()}>閉じる</button>
					</div>
					{bs.status.kind === 'err' && <div className="note">{bs.status.text}</div>}
				</>
			)}
			{fw.step === 'done' && (
				<>
					<p>{r.tag} が起動しました。</p>
					<RestoreRow />
					<button className="ghost" onClick={() => fw.reset()}>閉じる</button>
				</>
			)}
			{fw.error && <div className="note errText">{fw.error}</div>}
		</div>
	);
}

// 控えと今の設定を比べて、違いがあれば戻せるようにする
function RestoreRow() {
	useConfig();
	useFirmware();
	const [busy, setBusy] = useState(false);
	if (!fw.backup || !bs.connected) return null;
	if (fw.backup.boardKind !== bs.boardKind) return <p>別の種類の基板のバックアップなので、戻せません。</p>;
	const n = bs.settingsToRestore(fw.backup).length;
	if (n === 0) return <p>設定はバックアップと同じです。</p>;
	const restore = async () => {
		setBusy(true);
		await bs.restoreSettings(fw.backup!);
		setBusy(false);
	};
	return (
		<>
			<p>バックアップと違う設定が {n} 件あります。戻すと再起動します。</p>
			<div className="btnRow">
				<ConfirmButton className="primary" disabled={busy} onConfirm={restore} confirmText="もう一度押して戻す">
					<Icon.undo /> {busy ? '戻しています…' : 'バックアップから戻す'}
				</ConfirmButton>
			</div>
		</>
	);
}

function BackupCard() {
	useConfig();
	useFirmware();
	const input = useRef<HTMLInputElement>(null);
	const [error, setError] = useState('');
	const b = fw.backup;
	const download = () => {
		const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }));
		const a = document.createElement('a');
		a.href = url;
		a.download = `birdstrike-settings-${b!.savedAt.slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
	};
	const open = async (file?: File) => {
		if (!file) return;
		try {
			fw.loadBackup(await file.text());
			setError('');
		} catch (e) {
			setError(`読み込めませんでした: ${(e as Error).message}`);
		}
	};
	return (
		<div className="card">
			<h3>設定のバックアップ</h3>
			<p>{b ? `${new Date(b.savedAt).toLocaleString('ja-JP')}${b.firmware && `（${b.firmware}）`}` : 'まだありません。'}</p>
			<div className="btnRow">
				<button className="ghost" disabled={!bs.connected} onClick={() => fw.takeBackup()}>バックアップする</button>
				<button className="ghost" disabled={!b} onClick={download}>ファイルに保存</button>
				<button className="ghost" onClick={() => input.current?.click()}>ファイルから読み込む</button>
				<input ref={input} type="file" accept=".json,application/json" hidden
					onChange={(e) => { open(e.target.files?.[0]); e.target.value = ''; }} />
			</div>
			{error && <div className="note errText">{error}</div>}
			{b && fw.step === 'idle' && <RestoreRow />}
			<div className="note">
				インストールの前に自動でバックアップします。ボタン配置など、web-config だけにある設定は含みません。
			</div>
		</div>
	);
}

function ReleaseCard({ r, latest }: { r: Release; latest: boolean }) {
	useConfig();
	useFirmware();
	const dirty = bs.connected && bs.dirtyCount() > 0;
	const blocked = fw.step !== 'idle' || dirty || bs.isConverter;
	return (
		<details className="card release" open={latest}>
			<summary>
				<strong>{r.tag}</strong>
				{latest && <span className="tag accent">最新</span>}
				{r.prerelease && <span className="tag">ベータ</span>}
				{isCurrent(r) && <span className="tag ok">使用中</span>}
				<time dateTime={r.date}>{day(r.date)}</time>
			</summary>
			<Notes text={r.notes} />
			<div className="btnRow">
				<ConfirmButton className={latest ? 'primary' : ''} disabled={blocked}
					onConfirm={() => fw.start(r)} confirmText="もう一度押して開始">
					{isCurrent(r) ? '入れ直す' : 'インストール'}
				</ConfirmButton>
			</div>
			{dirty && <div className="note">先に未保存の変更を保存するか破棄してください。</div>}
		</details>
	);
}

export function FirmwarePage() {
	useConfig();
	useFirmware();
	useEffect(() => { fw.load(); }, []);
	const latest = fw.releases?.find((r) => !r.prerelease);
	return (
		<div>
			{bs.isConverter && (
				<div className="callout err"><span>パッド基板専用です。コンバーターには使えません。</span></div>
			)}
			<InstallCard />
			<div className="card">
				<h3>今のファームウェア</h3>
				<p>{!bs.connected ? '接続すると表示します。'
					: bs.firmwareVersion || `古いバージョンのため読み取れません（設定ch v${bs.protocolVersion}）。`}</p>
				<div className="note">
					古いバージョンに戻すと、設定が初期化されることがあります。設定はバックアップから戻せます。{!bs.connected && '接続していないとバックアップできません。'}
				</div>
			</div>
			<BackupCard />
			<h3 className="relHead">更新履歴</h3>
			{fw.listError && <div className="callout err"><span>一覧を読み込めませんでした: {fw.listError}</span></div>}
			{!fw.releases && !fw.listError && <p className="dim">読み込み中…</p>}
			{fw.releases?.map((r) => <ReleaseCard key={r.tag} r={r} latest={r === latest} />)}
		</div>
	);
}
