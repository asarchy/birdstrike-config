// GitHub のリリースからファームウェアを public/firmware/ に集める。
// リリースのファイルはブラウザから直接読めない (CORS) ので、ツールと一緒に配信する。
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const REPO = 'b1017034/GP2040-CE';
const SUFFIX = '_HML.uf2'; // パッド基板用だけ
const OUT = new URL('../public/firmware/', import.meta.url);

const headers = { 'User-Agent': 'birdstrike-config', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(url, init) {
	const res = await fetch(url, init);
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	return res;
}

const releases = await (await get(`https://api.github.com/repos/${REPO}/releases?per_page=100`, { headers })).json();
await mkdir(OUT, { recursive: true });

const index = [];
for (const r of releases) {
	const asset = !r.draft && r.assets.find((a) => a.name.endsWith(SUFFIX));
	if (!asset) continue;
	const want = asset.digest?.replace(/^sha256:/, '');
	const path = new URL(asset.name, OUT);
	const hash = (b) => createHash('sha256').update(b).digest('hex');
	let data = await readFile(path).catch(() => null);
	if (!data || !want || hash(data) !== want) {
		data = Buffer.from(await (await get(asset.browser_download_url)).arrayBuffer());
		if (want && hash(data) !== want) throw new Error(`${asset.name}: SHA-256 が一致しません`);
		await writeFile(path, data);
	}
	index.push({
		tag: r.tag_name, date: r.published_at, prerelease: r.prerelease, notes: r.body ?? '',
		file: asset.name, size: data.length, sha256: hash(data),
	});
	console.log(`${r.tag_name}  ${asset.name}`);
}
if (!index.length) throw new Error('リリースが見つかりません');
index.sort((a, b) => b.date.localeCompare(a.date));
await writeFile(new URL('index.json', OUT), JSON.stringify(index));
