# accusation_deckeditor

台灣桌遊《控訴》（Accusation）的組牌器與卡片搜尋，以 WIXOSS_deckeditor 為基礎改寫。非官方愛好者工具，卡牌圖像與遊戲內容版權屬原權利人所有。

## 使用方式
直接用瀏覽器開啟 `index.html`（電腦版組牌）或 `search/index.html`（手機友善，可安裝成 App）。兩頁的牌組與註解共用（localStorage）。

- 搜尋結果點一下 → 加入牌組，自動放到教主／儀式／主牌組；牌組中點一下 → 移除
- 滑鼠移到卡片上顯示大圖與效果，按住 ALT 可鎖定預覽
- 點預覽大圖（或 ALT＋點牌組的卡）→ 選擇異畫
- 選好教主後可按「帶入 OO 儀式」一次放入該教團的 3 張儀式
- 「只顯示目前教主／牌組可用的卡」：依教主的教團與已放的附屬教團過濾
- Deck Code：匯出／匯入、下載、存到 Deck List；也能貼上卡名清單，或「控訴-卡牌查詢與組牌」匯出的文字／JSON

## 搜尋頁語法
`f:`教團 `t:`種類 `y:`符號 `k:`效果關鍵字 `loc:`地點類型 `is:alt`；數值 `vol`／`聲量`、`guard`／`守護`、`cal`／`災厄`、`star`／`星塵` 可用 `= > >= < <= !=`。空格＝且，`-` 開頭＝排除，`"片語"`。
例：`f:鴉 t:信徒 聲量>=3`、`k:詠頌 y:夜幕`、`t:魔法 星塵<=2`

更新檔案後要把 `search/sw.js` 的 `CACHE` 版本往上加。

## 構築規則
- 教主 1＋儀式 3＋主牌組 20 = 24 張，每張卡限 1 張（這部分會阻擋）
- 以下只提示不阻擋：儀式與教主同教團；附屬教團最多 1 個；混用時主要教團最多 12、附屬教團最多 8；放逐者可算在任一邊

## 檔案
- `js/card_info.js`：卡片資料（由 `tools/build_card_info.py` 產生，勿手改）
- `js/common.js`：兩頁共用的卡圖、構築規則、Deck Code 解析
- `js/function.js`：`index.html` 專用；`search/app.js`：搜尋頁專用

## 資料
- 來源：[accusation-card-tool](https://github.com/lamb-liver/accusation-card-tool)（作者：羊肝）的 `public/cards.json`，213 張卡
- 卡圖外連 `accusation-card-tool.pages.dev`，本 repo 不含卡圖；讀不到時改用文字卡
- 2026-12-22 逐張比對卡面的聲量、守護、災厄、星塵、符號、地點類型，修正 1 筆：《鴉司祭》聲量 3 → 1（寫在 `tools/build_card_info.py` 的 `FIXES`）。效果文字照來源，未逐字校對
- 不記錄收錄彈數（系列）；異畫保留取得方式，用來區分卡圖

更新資料：

```
git clone --depth 1 https://github.com/lamb-liver/accusation-card-tool.git
python tools/build_card_info.py accusation-card-tool/public/cards.json
```

## Release note
20261231 v1.06
1. search/：牌組面板新增「刪除」按鈕，可刪除已儲存的牌組（與 deckeditor 主頁共用）

20261230 v1.05
1. search/：卡圖依捲動位置優先讀取（進入畫面才讀，快速捲過還沒讀完的卡圖會取消，讓頻寬留給目前看得到的卡）

20261228 v1.04
1. search/：黑暗模式下卡片資料表內的按鈕（如「列出專用卡」「關聯卡」）看不到字，改為淺色底深色字

20261228 v1.03
1. 牌組中不符合構築規則的卡改為紫色虛線框（與禁限卡外框區分）

20261224 v1.02
1. search/：卡圖讀取失敗時自動重試（隔 1.5／4／8 秒，仍失敗則捲回畫面時再試），修正手機快速滑動時部分卡圖讀不出來

20261223 v1.01
1. search/ 卡片搜尋頁：卡片詳細頁可左右滑切換上一張／下一張(往左滑＝下一張、往右滑＝上一張；短距離、上下或斜向滑動不會切換)

20261222 v1.00
1. First release.
