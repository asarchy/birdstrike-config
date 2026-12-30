# BirdStrike Config Tool

BirdStrike コントローラーをブラウザから設定する Web ツールです（WebHID）。

## 使い方

1. パソコン版の Chrome か Edge で開く
2. コントローラーを USB でつなぐ
3. 「接続」からデバイスを選ぶ

変更はすぐ反映され、「本体に保存」で残ります。

## 機能

- ライブビュー / 波形ビュー
- スティック: スケール、デッドゾーン、感度カーブ、フィルタ、角度補正
- キャリブレーション
- システム: 入力モード、自動切替、ライトバー、再起動
- ファームウェア: 更新履歴、インストール、設定のバックアップ

## 開発

```bash
npm install
npm run firmware  # リリースを public/firmware/ に取得
npm run dev       # http://localhost:8000
npm run build
```

`main` に push するとデプロイします。ファームウェアのリリース後は、Actions の
「Deploy to GitHub Pages」を手動で実行すると一覧に載ります。

通信仕様は `src/birdstrike.ts` の冒頭にあります。

個人プロジェクトです。特定の製品・メーカーとは無関係です。

## License

[MIT](./LICENSE)
