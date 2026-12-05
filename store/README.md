# Chrome ウェブストア申請ガイド

[Chrome Web Store デベロッパー ダッシュボード](https://chrome.google.com/webstore/devconsole) で入力する内容を、欄ごとにまとめています。各欄にそのまま貼り付けて使えます。

## 1. パッケージのアップロード

1. zip を作る（バージョンを上げたときも同じ手順）
   - Windows（PowerShell）：`tabnest` フォルダで `powershell -ExecutionPolicy Bypass -File store\build.ps1`
   - Mac：`tabnest` フォルダで `./store/build.sh`
   - `dist/tabnest-<バージョン>.zip` ができます。
2. ダッシュボードで「新しいアイテム」→ zip をアップロード

## 2. ストアの掲載情報（Store listing）

### 言語・カテゴリ

| 欄 | 入力値 |
|---|---|
| 言語 | 日本語（英語も追加可。英語の文面は下にあります） |
| カテゴリ | 仕事効率化 › ワークフローと計画（Productivity › Workflow & Planning） |

名前と概要（132文字以内）は `manifest.json` から自動で入ります。

### 説明（日本語）

```
タブが増えすぎて、どこに何があるか分からない。手作業でグループにまとめるのは面倒。
TabNest は、そんな悩みを AI で解決するタブ整理ツールです。

■ ✨ Clean up：ワンクリックでタブを自動整理
グループに入っていないタブを AI が内容ごとに分類し、名前と色の付いたタブグループにまとめます。既存のグループと同じ内容のタブは、そのグループに追加します。結果が気に入らなければ「元に戻す」で取り消せます。

■ 端末内の AI に対応
Chrome 内蔵の Gemini Nano を優先して使います。この場合、タブの情報は端末の外に出ません。Gemini Nano が使えない PC では、ご自身の Gemini API キーを設定すると Gemini API で分類します。

■ Favorites：よく使うサイトを固定
メールやカレンダーなど、毎日使うサイトをサイドパネルにアイコンで並べられます。クリックすると固定タブで開き、すでに開いていればそのタブに切り替えます。ドラッグで並べ替えもできます。

■ 縦型のタブ一覧
サイドパネルにグループごとのタブ一覧を表示します。ドラッグでタブの並べ替え、グループへの移動、グループごとの並べ替えができます。Chrome の縦型タブと組み合わせて使うのもおすすめです。

■ 2画面分割
タブ一覧からタブを選び、開いているタブか新しいタブと左右に並べて表示できます（Chrome 155 以降の分割ビューを使用）。

■ 使い方
ツールバーの TabNest アイコンをクリックするか、Alt+Shift+S でサイドパネルが開きます。

■ プライバシー
開発者がデータを収集することはありません。Gemini API を使う場合のみ、整理対象のタブのタイトルと URL が分類のために Google に送信されます。
```

### 説明（英語）

```
Too many tabs, and grouping them by hand takes forever? TabNest organizes your tabs with AI.

■ ✨ Clean up: organize tabs in one click
AI sorts your ungrouped tabs by topic into named, colored tab groups. Tabs that match an existing group are added to it. Don't like the result? Click Undo.

■ On-device AI first
TabNest uses Chrome's built-in Gemini Nano whenever it is available, so tab data never leaves your device. On computers without Gemini Nano, add your own Gemini API key to use the Gemini API instead.

■ Favorites: pin your everyday sites
Keep mail, calendar and other daily sites as icons in the side panel. Click to open as a pinned tab, or jump to it if it's already open. Drag to reorder.

■ Vertical tab list
See your tabs by group in the side panel. Drag to reorder tabs, move them between groups, or move whole groups. Works great together with Chrome's vertical tabs.

■ Split view
Show two tabs side by side: pick an open tab or a new tab (uses Chrome's split view, Chrome 155+).

■ How to open
Click the TabNest icon in the toolbar, or press Alt+Shift+S.

■ Privacy
The developer collects no data. Only when the Gemini API is used are the titles and URLs of the tabs being organized sent to Google for classification.
```

### 画像

| 欄 | ファイル |
|---|---|
| ストアアイコン（128×128） | `icons/icon128.png` |
| スクリーンショット（1280×800）日本語 | `store/images/ja/screenshot-1.png` 〜 `screenshot-4.png`（この順番で） |
| スクリーンショット（1280×800）英語・全言語向け | `store/images/en/screenshot-1.png` 〜 `screenshot-4.png`（この順番で） |
| プロモーション用タイル（小、440×280） | 日本語 `store/images/ja/promo-tile-440x280.png`、英語 `store/images/en/promo-tile-440x280.png` |

ダッシュボードでは「全言語向け」の画像に英語版を、日本語の掲載情報に日本語版を設定します。

### 連絡先・リンク

| 欄 | 入力値 |
|---|---|
| サポート用メールアドレス | nestninja.support@gmail.com |
| ホームページ URL・サポート URL | 空欄 |

## 3. プライバシーへの取り組み（Privacy practices）

### 単一用途（Single purpose）

```
ブラウザのタブを整理・管理すること。AI によるタブの自動グループ化、よく使うサイトの固定（Favorites）、サイドパネルでのタブの並べ替えとグループ移動、2画面分割を提供します。
```

### 権限が必要な理由（Permission justification）

| 権限 | 入力値 |
|---|---|
| tabs | タブのタイトルと URL を読み取り、サイドパネルのタブ一覧の表示、AI による分類、Favorites のタブの判定、並べ替えと画面分割を行うために使用します。 |
| tabGroups | AI の分類結果に従ってタブグループを作成・更新し、タブ一覧でグループの表示・折りたたみ・並べ替えを行うために使用します。 |
| sidePanel | Favorites、Clean up ボタン、タブ一覧をサイドパネルに表示するために使用します。 |
| storage | 設定、Favorites、Gemini API キー（端末内のみ）を保存するために使用します。 |
| favicon | タブ一覧と Favorites にサイトのアイコンを表示するために使用します。 |
| ホスト権限（generativelanguage.googleapis.com） | ユーザーが Gemini API キーを設定した場合に、タブのタイトルと URL を Gemini API に送ってカテゴリ分けするために使用します。Gemini Nano が使える場合は送信しません。 |

### リモートコード

「いいえ、リモートコードを使用していません」を選択。

### データの使用

収集するデータとして、次の2つにチェックします（Gemini API を使う場合に、タブの情報が Google に送られるため）。

- [x] ウェブ履歴（Web history）：整理対象タブの URL
- [x] ウェブサイトのコンテンツ（Website content）：整理対象タブのタイトル

その下の3つの宣言にすべてチェックします。

- [x] 承認されている用途以外で、ユーザーデータを第三者に販売・転送しない
- [x] 単一用途と関係のない目的で、ユーザーデータを使用・転送しない
- [x] 信用力の判断や融資の目的で、ユーザーデータを使用・転送しない

### プライバシー ポリシー URL

```
https://github.com/Kosuke-Mishima/tabnest/blob/main/PRIVACY.md
```

## 4. 配布（Distribution）

| 欄 | 入力値 |
|---|---|
| 公開設定 | 限定公開（Unlisted）※ ストア版で動作を確認してから「公開」に切り替える |
| 地域 | すべての地域 |
| 料金 | 無料 |

## 5. テスト手順（Test instructions、審査担当者向け・任意）

```
1. Click the TabNest toolbar icon (or press Alt+Shift+S) to open the side panel.
2. Favorites, the tab list (drag and drop) and split view (the ◫ button on a tab row, Chrome 155+) work without any setup.
3. Clean up uses Chrome's built-in Gemini Nano when available. If it is not available on the test device, open Settings and enter a Gemini API key (free from Google AI Studio), then click "Clean up" with several ungrouped tabs open.
```

## 6. 提出

「審査に提出」をクリックします。審査は通常数日かかります。結果はデベロッパー登録のメールアドレスに届きます。
