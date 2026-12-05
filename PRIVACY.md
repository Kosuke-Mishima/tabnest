# TabNest プライバシーポリシー / Privacy Policy

## 日本語

TabNest は、ユーザーのタブを整理するためだけにデータを扱います。

- **収集しない情報**：開発者のサーバーにデータを送信することはありません。アクセス解析も行いません。
- **Gemini Nano（端末内AI）を使う場合**：タブのタイトルとURLは端末内でのみ処理され、外部に送信されません。
- **Gemini API を使う場合**：Clean up の対象となるタブ（固定タブ・Favorites・グループ済みのタブを除く）のタイトルとURLが、分類のために Google の Gemini API に送信されます。送信データの扱いは [Gemini API 利用規約](https://ai.google.dev/gemini-api/terms) に従います。
- **お問い合わせ**：nestninja.support@gmail.com
- **保存する情報**：設定と Favorites は `chrome.storage.sync`（Googleアカウントで同期）に、Gemini API キーは `chrome.storage.local`（その端末内のみ）に保存されます。

## English

- TabNest never sends data to the developer, and has no analytics.
- With Gemini Nano (on-device), tab titles and URLs never leave your device.
- With Gemini API, titles and URLs of the tabs being organized (excluding pinned, Favorite and already-grouped tabs) are sent to Google's Gemini API for classification, subject to the Gemini API Terms.
- Contact: nestninja.support@gmail.com
- Settings and Favorites are stored in `chrome.storage.sync`; the API key is stored only in `chrome.storage.local`.
