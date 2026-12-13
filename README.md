# マイ時刻表

駅・路線・方面ごとの発車予定を表示するiPhone向けPWAです。

- **起動** [GitHub Pages](https://ttm-i.github.io/train_timemanager_pwa/)をSafariで開きます。ローカル開発では、リポジトリのルートで `python -m http.server 3000` を実行します。
- **公開** GitHubの Settings → Pages で `main` の `/(root)` を公開元に設定します。アプリのファイルを変更したら、HTML・JavaScriptの `?v=` とService Workerのキャッシュ名・対象URLを同じ版にそろえて更新します。
- **インストール** Safariの共有メニューから「ホーム画面に追加」を選びます。最初はオンラインで開き、読み込みを完了させます。更新を検知したら「最新版に更新」から切り替えます。
- **バックアップ** 設定 → バックアップ → ファイルに保存。復元時は「ファイルから復元」で保存したJSONを選択し、全置換を確認します。端末のデータ消去に備えて、ときどきファイルに保存してください。
- **祝日更新** 設定 → 祝日データから、取得元を開いて保存したCSVを取り込めます。以下はアプリ同梱データの更新手順です。内閣府の[祝日CSV](https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv)（CP932）を取得し、`holidays.json` の `dates` にISO形式の日付と名称を収録します。収録範囲の `firstYear`、`lastYear` とService Workerのキャッシュ名も更新します。
- **テスト** `node --test` を実行します。
