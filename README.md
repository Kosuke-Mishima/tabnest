# TabNest

Arc ブラウザのようなタブ整理を Chrome で実現する拡張機能です。

- **✨ Clean up**：ボタン1つで、グループに入っていないタブを AI がカテゴリ分けしてタブグループにまとめます（「元に戻す」で取り消せます）。
- **AI**：Chrome 内蔵の **Gemini Nano**（端末内・無料）を優先して使い、使えない場合は **Gemini API**（クラウド）に切り替えます。
- **Favorites**：Gmail や Google カレンダーなどをサイドパネルにアイコンで並べます。クリックすると固定タブで開き、すでに開いていればそのタブに切り替えます。
- **縦型タブ一覧**：サイドパネルにグループごとのタブ一覧を表示します。ドラッグで並べ替えやグループへの移動ができます。

Chrome の縦型タブ（タブバーを右クリック →「タブを縦に表示」）と併用すると、上のタブバーを消して Arc に近いレイアウトにできます。

対応環境：Chrome 138 以降（Windows / macOS）

## 使い方

| 操作 | 方法 |
|---|---|
| サイドパネルを開く | ツールバーの TabNest アイコンをクリック、または `Alt+Shift+S` |
| Favorites を追加 | 追加したいタブを開いて、サイドパネルの「＋」をクリック |
| Favorites を削除・並べ替え | アイコンを右クリックで削除、ドラッグで並べ替え |
| タブを整理 | 「✨ Clean up」をクリック |
| タブの並べ替え | タブ一覧でタブを別のタブの上下にドラッグ（グループ内のタブの上下に置くとそのグループに入る） |
| グループへの移動 | タブをグループ名の上にドラッグ |
| グループから出す | グループ外のタブの上下、または一覧末尾の枠にドラッグ |
| グループごと並べ替え | グループ名をドラッグ |
| AI の設定 | サイドパネル下の「設定」 |

### Clean up の対象

- 対象：グループに入っていない、通常のWebページのタブ
- 対象外：固定タブ、Favorites のサイト、すでにグループに入っているタブ、`chrome://` などのページ
- 既存のグループと同じ名前のカテゴリになったタブは、そのグループに追加されます。

### Gemini Nano を使うための条件

Gemini Nano は、ある程度のスペックのPC（目安：ストレージの空き 22GB 以上、メモリ 16GB 以上または VRAM 4GB 超のGPU）でのみ使えます。設定画面で「この端末の Gemini Nano」の状態を確認できます。初回は Clean up を押したときにモデルのダウンロードが始まります。

使えない端末では、[Google AI Studio](https://aistudio.google.com/apikey) で取得した Gemini API キーを設定画面に入力してください。

## 開発

ビルドは不要です。フォルダをそのまま Chrome に読み込めます。

1. `chrome://extensions` を開く
2. 右上の「デベロッパー モード」をオンにする
3. 「パッケージ化されていない拡張機能を読み込む」をクリックし、このフォルダを選ぶ
4. コードを変えたら、拡張機能カードの「更新」ボタン（↻）を押す

```
manifest.json      拡張機能の定義
background.js      サービスワーカー（サイドパネルの起動・初期 Favorites）
sidepanel.*        サイドパネルの画面（Favorites / Clean up / タブ一覧）
options.*          設定画面
lib/ai.js          Gemini Nano / Gemini API によるタブ分類
lib/tabs.js        グループ化・Favorites のタブ操作
lib/storage.js     設定の保存
_locales/          日本語・英語の文言
```

## Chrome ウェブストアへの公開

1. このフォルダを zip にまとめる（`manifest.json` が zip の直下に来るようにする）
2. [Chrome Web Store デベロッパー ダッシュボード](https://chrome.google.com/webstore/devconsole) に登録する（初回のみ登録料 5 USD）
3. zip をアップロードし、説明文・スクリーンショット（1280×800）・プライバシーポリシー（[PRIVACY.md](PRIVACY.md) の公開URL）を入力する
4. 「権限の理由」欄に以下を記入する
   - `tabs` / `tabGroups`：タブのタイトルとURLを読み取り、グループ化するため
   - `sidePanel`：Favorites とタブ一覧を表示するため
   - `storage`：設定と Favorites を保存するため
   - `favicon`：サイトのアイコンを表示するため
   - `generativelanguage.googleapis.com`：Gemini API でタブを分類するため（ユーザーがAPIキーを設定した場合のみ）
5. 審査に提出する（通常は数日）

## ライセンス

[MIT License](LICENSE)
