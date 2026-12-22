"""
由 accusation-card-tool 的 public/cards.json 產生 js/card_info.js

用法: python tools/build_card_info.py <cards.json> [YYYY-MM-DD]
(只讀 JSON，不需要額外套件；卡圖外連、不下載)
"""
import datetime
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 與卡面不符的資料 (2026-12-22 逐張比對卡面的聲量／守護／災厄／星塵／符號／地點類型)
FIXES = {
    "cro06": {"volume": 1},  # 鴉司祭：卡面聲量 1，cards.json 為 3
}
FACTIONS = ["白狐神社", "鴉教團", "瘋人院", "門教團", "逐光者", "禁忌廚房", "疫病中心", "紫靈山", "放逐者"]
TYPES = ["教主", "儀式", "信徒", "地點", "魔法"]
SYMBOLS = ["夜幕", "凋零", "野性", "自然", "知識", "煉金", "醫藥", "禁忌", "灰燼"]


def card_id(raw):
    """cro01 → CRO-01 (卡面印的編號)"""
    m = re.fullmatch(r"([a-z]{3})(\d{2})", raw)
    if not m:
        sys.exit("未知的卡號格式: " + raw)
    return m.group(1).upper() + "-" + m.group(2)


def num(v):
    return "" if v is None else v


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    with open(sys.argv[1], encoding="utf-8") as f:
        cards = json.load(f)
    built = sys.argv[2] if len(sys.argv) > 2 else datetime.date.today().isoformat()

    rows, arts = [], {}
    for c in cards:
        c = dict(c, **FIXES.get(c["id"], {}))
        for key, known in (("faction", FACTIONS), ("type", TYPES)):
            if c[key] not in known:
                sys.exit("未知的 %s: %s (%s)，請先加到 js/common.js 與本檔" % (key, c[key], c["id"]))
        for s in c["symbols"]:
            if s not in SYMBOLS:
                sys.exit("未知的符號: %s (%s)" % (s, c["id"]))
        cid = card_id(c["id"])
        cal = c.get("calamity")
        if c["type"] == "地點" and cal == 0:
            cal = None  # 卡面沒有災厄數字的地點，來源記為 0
        rows.append([cid, c["name"], c["faction"], c["type"], c.get("locationType", ""), num(c.get("volume")),
                     num(c.get("guard")), num(cal), num(c.get("stardust")), ",".join(c["symbols"]),
                     c["effect"].strip()])
        alt = c.get("alternates") or ([c["alternateSource"]] if c.get("hasAlternateArt") else [])
        arts[cid] = [[cid, c["id"], "一般版"]] + [
            [cid + "ab"[i], c["id"] + "alt" + ("" if i == 0 else str(i + 1)), "異畫：" + src] for i, src in enumerate(alt)]

    rows.sort(key=lambda r: (FACTIONS.index(r[2]), r[0]))
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    total = sum(len(v) for v in arts.values())
    out = """/*
	控訴 Accusation card data
	source: https://github.com/lamb-liver/accusation-card-tool (public/cards.json，作者：羊肝)
	built: %s (%d cards / %d arts)
	regenerate: python tools/build_card_info.py <cards.json>
	卡牌圖像與遊戲內容版權屬原權利人所有
*/

const ID = 0;	// 卡號 (卡面印的編號)
const NAME = 1;
const FACTION = 2;	// 教團
const TYPE = 3;
const LOCTYPE = 4;	// 地點類型
const VOLUME = 5;	// 聲量 (信徒)
const GUARD = 6;	// 守護 (地點)
const CALAMITY = 7;	// 災厄 ("" = 卡面沒有)
const STARDUST = 8;	// 星塵需求 (魔法)
const SYMBOL = 9;	// 符號，逗號分隔、可重複
const TEXT = 10;

const IMG_BASE = "https://accusation-card-tool.pages.dev/images/";

const cardData = [
%s
];

// 卡號 → [[版本卡號, 圖檔名, 取得方式], ...]；第一個是一般版
const ALT_ART = {
%s
};
""" % (built, len(rows), total, ",\n".join("\t" + dump(r) for r in rows),
       ",\n".join("\t%s:%s" % (dump(r[0]), dump(arts[r[0]])) for r in rows))
    with open(os.path.join(ROOT, "js", "card_info.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(out)
    print("%d cards, %d arts" % (len(rows), total))


if __name__ == "__main__":
    main()
