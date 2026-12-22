/*
	index.html 與 search/index.html 共用：常數、卡片索引、卡圖、構築規則、Deck Code 解析
	(先載入 card_info.js 再載入本檔)
*/

const LEADER_MAX = 1;
const RITUAL_MAX = 3;
const MAIN_MAX = 20;
const PRIMARY_MAX = 12;		// 混用附屬教團時，主要教團的上限
const SECONDARY_MAX = 8;	// 附屬教團的上限

const NEUTRAL = "放逐者";
const TYPE_LIST = ["教主", "儀式", "信徒", "地點", "魔法"];
const TYPE_HEX = { "教主": "#7a62a8", "儀式": "#c8385f", "信徒": "#4c9a4f", "地點": "#d07a24", "魔法": "#3a9dbb" };
const FACTION_LIST = ["白狐神社", "鴉教團", "瘋人院", "門教團", "逐光者", "禁忌廚房", "疫病中心", "紫靈山", "放逐者"];
const FACTION_HEX = {
	"白狐神社": "#e08a96", "鴉教團": "#6f7fb5", "瘋人院": "#4d5f8f", "門教團": "#7d9a68", "逐光者": "#e59a4e",
	"禁忌廚房": "#b5564f", "疫病中心": "#5fa3a8", "紫靈山": "#9468b8", "放逐者": "#8c8078"
};
const SYMBOL_LIST = ["夜幕", "凋零", "野性", "自然", "知識", "煉金", "醫藥", "禁忌", "灰燼"];
const SYMBOL_HEX = {
	"夜幕": "#4b3a8c", "凋零": "#55504f", "野性": "#9c5a24", "自然": "#2b8a47", "知識": "#17888d",
	"煉金": "#8a951f", "醫藥": "#a02a9c", "禁忌": "#b01f2e", "灰燼": "#d9481c"
};
const LOCTYPE_LIST = ["橋", "聖地", "墓園", "圖書館", "荒野", "庭院"];
// 效果關鍵字：[名稱, 比對用正規式]
const KEYWORD_LIST = [
	["詠頌", /詠頌/], ["駐守", /駐守/], ["解構", /解構/], ["獻祭", /獻祭/], ["聖戰", /聖戰/], ["供品", /供品/], ["附著", /附著/],
	["飛升", /飛升/], ["地點行動", /地點行動/], ["控訴時", /控訴時/], ["除外", /除外/], ["星塵效果", /星塵效果/]
];
// 卡面只寫關鍵字、沒有說明的能力
const KEYWORD_NOTE = {
	"聖戰": "可以襲擊敵方場上的罪惡信徒。",
	"供品": "無法控訴、無法襲擊，並且可以被對方信徒襲擊。"
};

var cardById = {};		// 卡號 → cardData 列
var cardByName = {};
var artToId = {};		// 版本卡號 → 卡號
var artByFile = {};		// 圖檔名 (cro01alt) → 版本卡號
const ART = 11;	// 牌組列才有：所選版本的卡號

(function() {
	cardData.forEach(function(c) {
		cardById[c[ID]] = c;
		cardByName[nameKey(c[NAME])] = c;
		ALT_ART[c[ID]].forEach(function(v) { artToId[v[0]] = c[ID]; artByFile[v[1]] = v[0]; });
	});
})();

function escapeHtml(s)
{
	return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function nameKey(s) { return String(s).normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim(); }
function csvList(s) { return s ? s.split(",") : []; }
function isLeader(c) { return c[TYPE] == "教主"; }
function isRitual(c) { return c[TYPE] == "儀式"; }
function zoneOf(c) { return isLeader(c) ? "leader" : (isRitual(c) ? "ritual" : "main"); }
function keywordsOf(c) { return KEYWORD_LIST.filter(function(k) { return k[1].test(c[TEXT]); }).map(function(k) { return k[0]; }); }

/* ========================================================= */
/*  Card image (text placeholder when the image cannot load)  */
/* ========================================================= */

var placeholderCache = {};
var failedSrc = {};
var srcCard = {};	// 圖片網址 → 卡 (讀取失敗時做文字卡用)

function artRow(card)
{
	var pid = deckCardId(card), v = ALT_ART[card[ID]];
	for(var i = 0; i < v.length; i++) if(v[i][0] == pid) return v[i];
	return v[0];
}

// 縮圖 320x447、大圖 640x893
function artUrl(art, big) { return IMG_BASE + art[1] + (big ? "-w640" : "-w320") + ".webp"; }

function cardImgSrc(card, big)
{
	if(!card) return "img/empty.jpg";
	var src = artUrl(artRow(card), big);
	srcCard[src] = card;
	return failedSrc[src] ? makePlaceholder(card) : src;
}

document.addEventListener('error', function(e) {
	var img = e.target;
	if(!img || img.tagName !== 'IMG') return;
	var src = img.getAttribute('src') || "";
	if(src.indexOf(IMG_BASE) != 0) return;
	failedSrc[src] = true;
	if(srcCard[src]) img.setAttribute('src', makePlaceholder(srcCard[src]));
}, true);

function statText(c)
{
	return [c[VOLUME] !== "" ? "聲量 " + c[VOLUME] : "", c[GUARD] !== "" ? "守護 " + c[GUARD] : "",
		c[CALAMITY] !== "" ? "災厄 " + c[CALAMITY] : "", c[STARDUST] !== "" ? "星塵 " + c[STARDUST] : ""].filter(function(s) { return s; }).join("　");
}

function makePlaceholder(card)
{
	if(placeholderCache[card[ID]]) return placeholderCache[card[ID]];
	var t = function(y, fs, fill, s) { return "<text x='320' y='" + y + "' font-size='" + fs + "' font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='" + fill + "'>" + escapeHtml(s) + "</text>"; };
	var lines = card[TEXT].replace(/\((\d)\*(..)\)/g, "$1$2").match(/.{1,17}/g) || [];
	var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='640' height='893' viewBox='0 0 640 893'>" +
		"<rect width='640' height='893' rx='30' fill='#111'/>" +
		"<rect x='18' y='18' width='604' height='857' rx='22' fill='none' stroke='" + TYPE_HEX[card[TYPE]] + "' stroke-width='8'/>" +
		"<rect x='40' y='40' width='560' height='150' rx='14' fill='" + FACTION_HEX[card[FACTION]] + "'/>" +
		t(112, 62, "#fff", card[NAME]) + t(168, 34, "#fff", card[FACTION] + "-" + card[TYPE] + (card[LOCTYPE] ? "・" + card[LOCTYPE] : "")) +
		t(260, 42, "#fff", statText(card));
	svg += "<rect x='40' y='300' width='560' height='450' rx='14' fill='#fff' opacity='0.9'/>";
	lines.slice(0, 9).forEach(function(l, i) { svg += t(350 + i * 46, 31, "#222", l); });
	svg += t(806, 38, "#fff", csvList(card[SYMBOL]).join("　")) + t(852, 28, "#ccc", card[ID]) + "</svg>";
	return placeholderCache[card[ID]] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

/* ========================================================= */
/*  構築規則                                                   */
/* ========================================================= */
/* 教主 1＋儀式 3（同教團）＋主牌組 20 = 24 張，每張卡限 1 張。
 * 主牌組可混 1 個附屬教團：主要教團 12、附屬教團 8；放逐者可算在任一邊。 */

// deck = {leader: [], ritual: [], main: []}
function allCards(deck) { return deck.leader.concat(deck.ritual, deck.main); }

// 主要教團：以教主為準，沒有教主時看儀式
function primaryOf(deck) { var c = deck.leader[0] || deck.ritual[0]; return c ? c[FACTION] : ""; }

function factionCount(arr)
{
	var n = {};
	arr.forEach(function(c) { n[c[FACTION]] = (n[c[FACTION]] || 0) + 1; });
	return n;
}

// 附屬教團 (依加入主牌組的張數多→少)
function secondariesOf(deck)
{
	var p = primaryOf(deck), n = factionCount(deck.main);
	if(!p) return [];
	return FACTION_LIST.filter(function(f) { return n[f] && f != p && f != NEUTRAL; }).sort(function(a, b) { return n[b] - n[a]; });
}

// 不能放進目前牌組的理由；可以放回傳 ""
function illegalReason(c, deck)
{
	var p = primaryOf(deck);
	if(!p || isLeader(c) || c[FACTION] == p) return "";
	if(isRitual(c)) return "儀式須與教主同教團（" + p + "）";
	if(c[FACTION] == NEUTRAL) return "";
	var sec = secondariesOf(deck);
	if(sec.length && c[FACTION] != sec[0]) return "附屬教團只能有 1 個（目前：" + sec[0] + "）";
	return "";
}

// 「只顯示目前牌組可用的卡」：教團限制＋教團張數已滿的不列
function usableInDeck(c, deck)
{
	if(illegalReason(c, deck)) return false;
	var p = primaryOf(deck);
	if(!p || zoneOf(c) != "main" || c[FACTION] == NEUTRAL) return true;
	var n = factionCount(deck.main), sec = secondariesOf(deck);
	if(inDeck(c, deck)) return true;
	if(c[FACTION] == p) return !sec.length || (n[p] || 0) < PRIMARY_MAX;
	return (n[c[FACTION]] || 0) < SECONDARY_MAX && (n[p] || 0) <= PRIMARY_MAX;
}

function inDeck(c, deck) { return allCards(deck).some(function(r) { return r[ID] == c[ID]; }); }

const ZONE_MAX = { leader: LEADER_MAX, ritual: RITUAL_MAX, main: MAIN_MAX };

// 加不進去的理由 (只擋張數)；可以加回傳 ""
function limitReason(c, deck)
{
	if(inDeck(c, deck)) return "每張卡只能放 1 張（" + c[NAME] + " 已在牌組中）";
	var z = zoneOf(c);
	if(deck[z].length < ZONE_MAX[z]) return "";
	if(z == "leader") return "教主只能 1 張，請先移出目前的教主（" + deck.leader[0][NAME] + "）";
	return z == "ritual" ? "儀式最多 " + RITUAL_MAX + " 張，請先移出" : "主牌組最多 " + MAIN_MAX + " 張，請先移出";
}

function deckWarnings(deck)
{
	var w = [], p = primaryOf(deck);
	if(!allCards(deck).length) return w;
	if(!deck.leader.length) w.push("尚未選擇教主");
	var bad = deck.ritual.filter(function(c) { return illegalReason(c, deck); }).length;
	if(bad) w.push("儀式須與教主同教團：" + bad + " 張不符");
	if(!p) return w;
	var sec = secondariesOf(deck), n = factionCount(deck.main);
	if(sec.length > 1) w.push("附屬教團只能有 1 個：" + sec.join("、"));
	if(sec.length && n[p] > PRIMARY_MAX) w.push("混用附屬教團時，主要教團最多 " + PRIMARY_MAX + " 張（" + p + " " + n[p] + " 張）");
	sec.forEach(function(f) { if(n[f] > SECONDARY_MAX) w.push("附屬教團最多 " + SECONDARY_MAX + " 張（" + f + " " + n[f] + " 張）"); });
	return w;
}

function factionRituals(f) { return cardData.filter(function(c) { return isRitual(c) && c[FACTION] == f; }); }

// 牌組全部的符號數 (含教主、儀式)
function symbolCount(arr)
{
	var n = {};
	arr.forEach(function(c) { csvList(c[SYMBOL]).forEach(function(s) { n[s] = (n[s] || 0) + 1; }); });
	return n;
}

/* ========================================================= */
/*  Sort helpers                                              */
/* ========================================================= */

function typeIdx(c) { return TYPE_LIST.indexOf(c[TYPE]); }
function cmpText(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }
// 牌組順序：種類 → 教團 (主要→附屬→放逐者) → 卡號
function deckSorter(deck)
{
	var p = primaryOf(deck);
	var rank = function(c) { return c[FACTION] == p ? -1 : FACTION_LIST.indexOf(c[FACTION]); };
	return function(a, b) { return typeIdx(a) - typeIdx(b) || rank(a) - rank(b) || cmpText(a[ID], b[ID]); };
}

/* ========================================================= */
/*  效果文字                                                   */
/* ========================================================= */

function symbolHtml(s, n)
{
	return "<i class='tk' style='background:" + SYMBOL_HEX[s] + "'>" + s + (n > 1 ? "×" + n : "") + "</i>";
}

// 符號欄：同符號合併
function symbolsHtml(c)
{
	var n = symbolCount([c]);
	return Object.keys(n).map(function(s) { return symbolHtml(s, n[s]); }).join(" ");
}

function formatText(t)
{
	var s = escapeHtml(t.replace(/。(?=.)/g, "。\n"));
	s = s.replace(/\((?:(\d)\*)?(夜幕|凋零|野性|自然|知識|煉金|醫藥|禁忌|灰燼)\)/g, function(m, n, k) { return symbolHtml(k, +n || 1); });
	s = s.replace(/^(詠頌|地點行動|星塵效果|執行儀式|供品|聖戰|駐守\d|解構\d|飛升)(?=[：。<]|$)/gm, "<b style='color:#c2185b'>$1</b>");
	return s.replace(/\n/g, "<br>");
}

// 卡面沒有說明的關鍵字
function keywordNotes(c)
{
	return Object.keys(KEYWORD_NOTE).filter(function(k) { return new RegExp("(^|。)" + k + "[：。]").test(c[TEXT]) || c[TEXT].indexOf("獲得" + k) != -1; })
		.map(function(k) { return k + "：" + KEYWORD_NOTE[k]; });
}

/* ========================================================= */
/*  Deck Code                                                 */
/* ========================================================= */

/* 每行找卡號 (CRO-01、CRO-01a；cro01、cro01alt 也可以)，沒有卡號就當卡名。
 *   main,CRO-05,CRO-06a,...        (本站 Deck Code)
 *   · 鴉司祭（cro06）              (accusation-card-tool 的文字清單／JSON)
 *   鴉司祭                          (純卡名)
 * 放到哪一區由卡片種類決定；重複與超過張數的卡列在 dropped */
function parseCode(text)
{
	var r = { leader: [], ritual: [], main: [], unknown: [], dropped: [] };
	var put = function(c) { if(limitReason(c, r)) r.dropped.push(c[NAME]); else r[zoneOf(c)].push(c); };
	String(text || "").replace(/\r/g, "").split("\n").forEach(function(line) {
		line = line.trim();
		var found = 0;
		line.replace(/\b([A-Za-z]{3})-?(\d{2})(alt\d?|[ab])?(?![A-Za-z0-9])/g, function(m, set, no, art) {
			var c = cardFromCode(set, no, art || "");
			if(c) put(c); else r.unknown.push(m);
			found++;
		});
		if(found) return;
		line = line.replace(/^(leader|ritual|main)\b,?/i, "").replace(/^[·・･*\-]\s*/, "").replace(/^\d+\s*[x×]?\s+/i, "").replace(/（.*$/, "").trim();
		if(!line) return;
		var c = cardByName[nameKey(line)];
		if(c) put(c);
		else if(!/^[═【(（{}\[\]"]|^(教主|儀式|主牌組|信徒|地點|魔法|構築規則|總張數)/.test(line)) r.unknown.push(line);
	});
	return r;
}

function cardFromCode(set, no, art)
{
	var key = set.toUpperCase() + "-" + no;
	if(!cardById[key]) return null;
	if(/^alt/i.test(art)) art = artByFile[set.toLowerCase() + no + art.toLowerCase()] || key;
	else art = key + art.toLowerCase();
	return withArt(cardById[key], art);
}

function withArt(card, key)
{
	if(!card || !key || artToId[key] != card[ID]) return card;
	var c = cardById[card[ID]];
	if(key == c[ID]) return c;
	c = c.slice();
	c[ART] = key;
	return c;
}

function deckCardId(row) { return row[ART] || row[ID]; }

function buildDeckCode(deck)
{
	return ["leader", "ritual", "main"].map(function(z) { return [z].concat(deck[z].map(deckCardId)).join(","); }).join("\n");
}

function loadMessage(r)
{
	var few = function(a) { return a.slice(0, 5).join("、") + (a.length > 5 ? " …等 " + a.length + " 筆" : ""); };
	return [r.unknown.length ? "找不到的卡：" + few(r.unknown) : "", r.dropped.length ? "重複或超過張數而略過：" + few(r.dropped) : ""].filter(function(s) { return s; }).join("／");
}
