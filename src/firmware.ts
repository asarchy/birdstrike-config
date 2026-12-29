// ファームウェアの一覧・書き込みと、設定の控え
//
// 書き込みは BOOTSEL の RPI-RP2 ドライブへ UF2 を保存して行う。Windows は RP2040 の
// PICOBOOT に標準ドライバーを当てないので、WebUSB では書き込めない。

import { useSyncExternalStore } from 'react';
import { bs, type SettingsBackup } from './birdstrike';

export interface Release {
	tag: string; date: string; prerelease: boolean; notes: string;
	file: string; size: number; sha256: string;
}

// drive: RPI-RP2 を選んでもらう / reconnect: 起動した本体につなぎ直してもらう
export type Step = 'idle' | 'preparing' | 'drive' | 'writing' | 'reconnect' | 'done';

declare global {
	interface Window {
		showDirectoryPicker?(options?: { id?: string; mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>;
	}
}

const BASE = `${import.meta.env.BASE_URL}firmware/`;
const BACKUP_KEY = 'settingsBackup';
const UF2_BLOCK = 512, FAMILY_RP2040 = 0xe48bff56;

export const canWriteDrive = () => !!window.showDirectoryPicker;
export const fileUrl = (r: Release) => BASE + r.file;

// RP2040 用の UF2 として最後まで揃っているか
export function checkUf2(data: ArrayBuffer): boolean {
	if (!data.byteLength || data.byteLength % UF2_BLOCK) return false;
	const dv = new DataView(data);
	const n = data.byteLength / UF2_BLOCK;
	for (let i = 0; i < n; i++) {
		const o = i * UF2_BLOCK;
		if (dv.getUint32(o, true) !== 0x0a324655 || dv.getUint32(o + 4, true) !== 0x9e5d5157 ||
			dv.getUint32(o + 508, true) !== 0x0ab16f30 || dv.getUint32(o + 28, true) !== FAMILY_RP2040 ||
			dv.getUint32(o + 20, true) !== i || dv.getUint32(o + 24, true) !== n) return false;
	}
	return true;
}

async function isBootDrive(dir: FileSystemDirectoryHandle): Promise<boolean> {
	try {
		const info = await (await dir.getFileHandle('INFO_UF2.TXT')).getFile();
		return /Board-ID:\s*RPI-RP2\b/.test(await info.text());
	} catch {
		return false;
	}
}

class FirmwareStore {
	releases: Release[] | null = null;
	listError = '';
	step: Step = 'idle';
	target: Release | null = null;
	error = '';
	backup: SettingsBackup | null = null;
	private data: ArrayBuffer | null = null;

	private version = 0;
	private listeners = new Set<() => void>();
	subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
	getVersion = () => this.version;
	private emit() { this.version++; this.listeners.forEach((f) => f()); }

	constructor() {
		try {
			this.backup = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null');
		} catch { /* 読めなければ控えなし */ }
	}

	async load() {
		if (this.releases) return;
		this.listError = '';
		try {
			const res = await fetch(`${BASE}index.json`, { cache: 'no-cache' });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			this.releases = await res.json();
		} catch (e) {
			this.listError = (e as Error).message;
		}
		this.emit();
	}

	get busy() { return this.step === 'preparing' || this.step === 'writing'; }

	takeBackup() {
		const next = bs.exportSettings(), prev = this.backup;
		// 今の版にない設定は、新しい版に戻ったときのために前の控えから引き継ぐ
		if (prev?.boardKind === next.boardKind) next.values = { ...prev.values, ...next.values };
		this.backup = next;
		try {
			localStorage.setItem(BACKUP_KEY, JSON.stringify(this.backup));
		} catch { /* 保存できなくても、このページを開いている間は使える */ }
		this.emit();
	}

	loadBackup(text: string) {
		const b = JSON.parse(text) as SettingsBackup;
		if (b?.format !== 'birdstrike-settings' || !b.values || typeof b.values !== 'object')
			throw new Error('設定の控えではないファイルです');
		this.backup = b;
		this.emit();
	}

	// ファイルを確かめ、設定を控えてから本体を書き込み待ちにする
	async start(r: Release) {
		if (this.busy) return;
		this.target = r;
		this.error = '';
		this.step = 'preparing';
		this.emit();
		try {
			const res = await fetch(fileUrl(r));
			if (!res.ok) throw new Error(`ダウンロードできませんでした (HTTP ${res.status})`);
			const data = await res.arrayBuffer();
			const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
			const hex = Array.from(sum, (b) => b.toString(16).padStart(2, '0')).join('');
			if (hex !== r.sha256 || !checkUf2(data)) throw new Error('ダウンロードしたファイルが壊れています');
			this.data = data;
			if (bs.connected) {
				this.takeBackup();
				await bs.reboot(1);
			}
			this.step = 'drive';
		} catch (e) {
			this.error = (e as Error).message;
			this.step = 'idle';
		}
		this.emit();
	}

	// ボタンのクリックから直接呼ぶこと (フォルダー選択に必要)
	async write() {
		if (!this.target || !this.data || !window.showDirectoryPicker) return;
		this.error = '';
		let dir: FileSystemDirectoryHandle;
		try {
			dir = await window.showDirectoryPicker({ id: 'rpi-rp2', mode: 'readwrite' });
		} catch (e) {
			if ((e as Error).name !== 'AbortError') this.error = (e as Error).message;
			this.emit();
			return;
		}
		if (!(await isBootDrive(dir))) {
			this.error = '選んだ場所は RPI-RP2 ドライブではありません。もう一度選んでください。';
			this.emit();
			return;
		}
		this.step = 'writing';
		this.emit();
		let failure = '';
		try {
			const file = await dir.getFileHandle('firmware.uf2', { create: true });
			const out = await file.createWritable();
			await out.write(this.data);
			await out.close();
		} catch (e) {
			// 書き終わると本体がすぐ再起動してドライブが消えるので、ここに来るのは普通のこと
			failure = (e as Error).message;
		}
		// 最後まで届いていればドライブは消える
		for (let i = 0; i < 20 && this.step === 'writing'; i++) {
			if (!(await isBootDrive(dir))) {
				this.written();
				return;
			}
			await new Promise((r) => setTimeout(r, 500));
		}
		if (this.step !== 'writing') return;
		this.error = `書き込みが終わりませんでした${failure && ` (${failure})`}。もう一度試すか、下の手動の方法を使ってください。`;
		this.step = 'drive';
		this.emit();
	}

	// 書き込みが済んだ (手動でコピーした場合も含む)
	written() {
		this.step = bs.connected ? 'done' : 'reconnect';
		this.emit();
	}

	onConnected() {
		if (this.step === 'drive') {
			this.reset(); // 書き込まずにつなぎ直した
		} else if (this.step === 'writing' || this.step === 'reconnect') {
			this.step = 'done';
			this.emit();
		}
	}

	reset() {
		this.step = 'idle';
		this.target = null;
		this.data = null;
		this.error = '';
		this.emit();
	}
}

export const fw = new FirmwareStore();

let wasConnected = false;
bs.subscribeConfig(() => {
	if (bs.connected && !wasConnected) fw.onConnected();
	wasConnected = bs.connected;
});

export function useFirmware(): number {
	return useSyncExternalStore(fw.subscribe, fw.getVersion);
}
