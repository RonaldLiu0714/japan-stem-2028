# 2028 年 4 月入學｜日本大學升學研究（自用）

以日本大學理工學部日語授課新生為對象的離線研究手帖（涵蓋早稻田、慶應及東京大學等 20 所日本大學）。下載 [dist/index.html](dist/index.html) 並用瀏覽器開啟，即可查閱院校、依出願批次與專業方向篩選比較、檢視跨批次時間軸及勾選 EJU 考綱。收藏與進度存在目前瀏覽器，可在「我的備考」匯出及合併 JSON 備份。

## 資料庫

[SQLite 資料庫](data/admissions.sqlite) 收錄 routes（途徑）、sources（官方文件）、events（校別日程）、shared_calendar（全國考試）及 syllabus（考綱）。以 routes.id 連接 sources.route_id 與 events.route_id。相同日期與招生規定可能適用多個招生單位。

結構化原始資料在 data/admissions.json、data/calendar.json、data/eju.json。查詢示例：

```sql
SELECT school, unit, route, year, status FROM routes
WHERE year = 2028 ORDER BY school, unit;
```

## 更新

1. 核對官方要項與適用範圍，在 JSON 更新對應欄位、來源章節與查證日。新年度新增紀錄，保留舊年度。
2. 在專案根目錄執行 `python3 build.py` 產出 HTML 與 SQLite。建置僅需 Python 3.9+ 標準函式庫；只想檢查資料可執行 `python3 build.py --check`。
3. 執行 `node tests/calendar.cjs`（Node 18+）檢查日程與匯出。
4. 一併提交 JSON、SQLite 和 HTML。查證日位於頁面範本和來源紀錄中。CI 會重新建置並比對 `dist/index.html`，忘記重建時檢查會失敗。

互動地圖可從 [GitHub Pages 地圖頁](https://ronaldliu0714.github.io/japan-stem-2028/#map) 開啟。Google Maps API 金鑰有網域限制，雙擊開啟的離線 HTML 不會載入地圖。

若要在本機預覽，先執行 `python3 -m http.server -d dist 8000`，再於瀏覽器開啟 `http://localhost:8000/#map`，並在地圖頁的「底圖與查詢設定」填入允許 localhost 的 API 金鑰。

招生變更公告可能僅適用個別學科或選拔方式。各校出願時間跨度極大（前一年 6 月早鳥至翌年 1–2 月冬季主力），「科目吻合」指當年度的備考科目組合，個人出願資格、事前審查期限、考試分數及文件期限仍需逐項核對。尚待確認欄位依各校正式要項補錄。

## 歷年人數、文件與日程

- [research.json](https://github.com/RonaldLiu0714/japan-stem-2028/blob/main/data/research.json) 對應 SQLite 的 admission_stats 和 application_guides。前者依校名、途徑、統計單位與入學年區分，後者依校名、途徑與入學年匹配。學部或學科合計不得按所屬學系重複加總。受驗人數缺值為 NULL，請同時查看 section 的選考階段。
- 文件清單節錄要項，勾選進度只存於瀏覽器，可隨備考資料備份。未核對清單的途徑仍列原有出願條件與官方連結。
- routes.certainty 區分往年、預告、正式及待確認。日程預設顯示官方確定日期。推估只在前端將往年日期按入學年差平移，遇閏日取月底，不校正假日。預告和推估均以暫定事件匯出。
- SQLite 保留每條途徑的日程。網頁合併同校相同年度、狀態、日期、類別與說明的事件，保留全部 routeIds。建置後執行 `node tests/calendar.cjs` 檢查逐條收藏及匯出結果。
