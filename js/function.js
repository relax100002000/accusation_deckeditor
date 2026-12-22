/*
	控訴 Accusation Deck Builder
	based on WIXOSS_deckeditor

	加卡時只擋張數上限，教團限制只提示、不阻擋：
	- 教主 1／儀式 3／主牌組 20，每張卡限 1 張；滿了要先移出才能放入另一張
	- 儀式與教主同教團；主牌組可混 1 個附屬教團（主要 12／附屬 8），放逐者可算在任一邊
*/

const PAGE_SIZE = 10;

const DECK_LIST_KEY = "ACCDeckNameList";
const DECK_KEY_PREFIX = "ACC_deck_";
const COMMENT_SUFFIX = "_ACCcomment";
const DARK_KEY = "acc_dark_mode";

var rdeckArr = [];
var page = 0;

var deck = {leader: [], ritual: [], main: []};

var deckNamelist = [];

var typeobj = null, factionobj = null, symbolobj = null;

/* ========================================================= */
/*  Init                                                      */
/* ========================================================= */

// function.js is loaded before jQuery, so wait for DOMContentLoaded instead of $(document).ready
window.addEventListener('DOMContentLoaded', function() {
	buildFilterControls();
	buildDeckSlots();
	buildResultSlots();
	buildCharts();
	showInfotable(null);

	document.getElementById('fileinput').addEventListener('change', readSingleFile, false);
	document.getElementById('commentFileinput').addEventListener('change', readSingleCommentFile, false);

	$("#textsearch").keydown(function(event) {
		if(event.keyCode == 13) search();
	});
	$(".filter-select, .range-input, #onlyUsable, #hideInDeck").change(search);
	$("#symbolMode").change(onSymbolMode);

	onloaddeck();
	showAlldeck();
	search();
	updateDarkModeButton();
	applyDarkModeImages();
});

function hideInfo()
{
	$('#cardinformation').css('visibility', 'hidden');
}

function fillSelect(sel, all, list, labelFn)
{
	var str = "<option value=\"0\">" + all + "</option>";
	for(var i = 0; i < list.length; i++) str += "<option value=\"" + escapeHtml(list[i]) + "\">" + escapeHtml(labelFn ? labelFn(list[i]) : list[i]) + "</option>";
	$(sel).html(str);
}

const RANGES = [["聲量", VOLUME], ["守護", GUARD], ["災厄", CALAMITY], ["星塵", STARDUST]];

function buildFilterControls()
{
	var check = function(id, cls, hex, label) {
		return "<input type='checkbox' id='" + id + "' class='" + cls + "' checked><span onclick='clickSpan(this)'>" + (hex ? "<i class='color-chip' style='background:" + hex + "'></i>" : "") + label + " </span>";
	};
	$("#factionRow").html(FACTION_LIST.map(function(f, i) { return check("f_" + i, "faction-check", FACTION_HEX[f], f) + (i == 4 ? "<br>" : "&ensp;"); }).join(""));
	$("#symbolRow").html("符號&ensp;" + SYMBOL_LIST.map(function(s, i) { return check("s_" + i, "symbol-check", SYMBOL_HEX[s], s) + (i == 4 ? "<br>" : "&ensp;"); }).join("") + check("s_none", "symbol-check", "", "無符號") +
		"&ensp;<select id='symbolMode'><option value='any'>含任一</option><option value='all'>全部都有</option></select>");
	$("#rangeRow").html(RANGES.map(function(r, i) {
		return r[0] + " <input type='number' min='0' class='range-input' id='min_" + i + "'>～<input type='number' min='0' class='range-input' id='max_" + i + "'>";
	}).join("&ensp;"));
	fillSelect("#selectKeyword", "--全部效果關鍵字--", KEYWORD_LIST.map(function(k) { return k[0]; }));
	fillSelect("#selectLoc", "--全部地點類型--", LOCTYPE_LIST);
}

// 切到「全部都有」時，若符號仍全勾就先清空，方便只勾要的
function onSymbolMode()
{
	if($("#symbolMode").val() == "all" && $(".symbol-check:not(:checked)").length == 0) $(".symbol-check").prop("checked", false);
	search();
}

/* ========================================================= */
/*  Slots                                                     */
/* ========================================================= */

function slotImg(zone, idx, w, h)
{
	return "<img id=\"" + zone + "_" + idx + "\" class=\"deck-slot\" width=\"" + w + "px\" height=\"" + h + "px\" src=\"img/empty.jpg\" alt=\"\"" +
		" onmouseover=\"onmouseShow(this, 'deck');\"" +
		" onclick=\"delDeck('" + zone + "', " + idx + ");\"" +
		" oncontextmenu=\"return false;\">";
}

const SLOT_ROW = 7;	// 主牌組每列張數

function buildDeckSlots()
{
	var i, str = "";
	$("#leaderZone").html(slotImg("leader", 0, 147, 205));
	for(i = 0; i < RITUAL_MAX; i++) str += slotImg("ritual", i, 147, 205);
	$("#ritualZone").html(str);
	str = "";
	for(i = 0; i < MAIN_MAX; i++) str += slotImg("main", i, 123, 172) + (i % SLOT_ROW == SLOT_ROW - 1 ? "<br>" : "");
	$("#mainZone").html(str);
}

function buildResultSlots()
{
	var i, s0 = "", s1 = "";
	for(i = 0; i < PAGE_SIZE; i++)
	{
		var tag = "<img id=\"rdeck_" + i + "\" class=\"deck-slot\" onmouseover=\"onmouseShow(this, 'search');\" onclick=\"addDeck(this)\" oncontextmenu=\"addDeck(this); return false;\" alt=\"\" height=\"172px\" width=\"123px\" src=\"img/empty.jpg\"> ";
		if(i < PAGE_SIZE / 2) s0 += tag; else s1 += tag;
	}
	$("#resultRow0").html(s0);
	$("#resultRow1").html(s1);
}

/* ========================================================= */
/*  Search                                                    */
/* ========================================================= */

var hayCache = {};
function haystack(c)
{
	return hayCache[c[ID]] = hayCache[c[ID]] || nameKey([c[ID], c[ID].replace("-", ""), c[NAME], c[FACTION], c[TYPE], c[LOCTYPE], c[SYMBOL], c[TEXT].replace(/[()]/g, "")].join(" "));
}

function checkedNames(cls, list)
{
	return list.filter(function(x, i) { return $("#" + cls + "_" + i).prop("checked"); });
}

function search(keepPage)
{
	// "..." 內的空白視為同一個關鍵字
	var keywords = (nameKey($("#textsearch").val()).match(/"[^"]+"|[^\s"]+/g) || []).map(function(s) { return s.replace(/"/g, ""); });
	var types = checkedNames("t", TYPE_LIST), factions = checkedNames("f", FACTION_LIST), symbols = checkedNames("s", SYMBOL_LIST);
	var noSymbol = $("#s_none").prop("checked"), allSymbols = $("#symbolMode").val() == "all";
	var kw = $("#selectKeyword").val(), loc = $("#selectLoc").val(), art = $("#selectArt").val();
	var ranges = RANGES.map(function(r, i) { return [r[1], $("#min_" + i).val(), $("#max_" + i).val()]; }).filter(function(r) { return r[1] !== "" || r[2] !== ""; });
	var onlyUsable = $("#onlyUsable").prop("checked"), hideInDeck = $("#hideInDeck").prop("checked");

	rdeckArr = cardData.filter(function(c) {
		if(types.indexOf(c[TYPE]) == -1 || factions.indexOf(c[FACTION]) == -1) return false;
		var sy = csvList(c[SYMBOL]);
		if(allSymbols) { if(!symbols.every(function(s) { return sy.indexOf(s) != -1; }) || (noSymbol && sy.length)) return false; }
		else if(sy.length ? !sy.some(function(s) { return symbols.indexOf(s) != -1; }) : !noSymbol) return false;
		if(kw != "0" && keywordsOf(c).indexOf(kw) == -1) return false;
		if(loc != "0" && c[LOCTYPE] != loc) return false;
		if(art == "1" && ALT_ART[c[ID]].length < 2) return false;
		if(!ranges.every(function(r) { return c[r[0]] !== "" && (r[1] === "" || c[r[0]] >= +r[1]) && (r[2] === "" || c[r[0]] <= +r[2]); })) return false;
		// 已選教主時不列其他教主 (只勾「教主」時除外，方便換教主)
		if(onlyUsable && (isLeader(c) && deck.leader.length ? types.length > 1 && !inDeck(c, deck) : !usableInDeck(c, deck))) return false;
		if(hideInDeck && inDeck(c, deck)) return false;
		var hay = haystack(c);
		return keywords.every(function(k) { return hay.indexOf(k) != -1; });
	});

	// cardData 已照教團→卡號；Array.sort 為穩定排序，同值時維持原順序。沒有該數值的卡排最後
	var by = function(col, dir) { return function(a, b) { return (a[col] === "") - (b[col] === "") || (a[col] - b[col]) * dir; }; };
	var sorters = {
		"1": function(a, b) { return typeIdx(a) - typeIdx(b); },
		"2": by(VOLUME, -1), "3": by(GUARD, -1), "4": by(CALAMITY, -1), "5": by(STARDUST, 1),
		"6": function(a, b) { return a[NAME].localeCompare(b[NAME], "zh-Hant"); }
	};
	var sorter = sorters[$("#selectSort").val()];
	if(sorter) rdeckArr.sort(sorter);

	if(keepPage !== true) page = 0;
	page = Math.min(page, Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1));
	showrdeck();
}

function checkall()
{
	$("#filterBox input[type=checkbox]").not("#onlyUsable, #hideInDeck").prop("checked", true);
}

function uncheckall()
{
	$("#filterBox input[type=checkbox]").prop("checked", false);
	$("#textsearch").val("");
	$(".range-input").val("");
	$(".filter-select, #symbolMode").each(function() { this.selectedIndex = 0; });
}

function clickSpan(x)
{
	var cb = $(x).prev("input");
	cb.prop("checked", cb.attr("type") == "radio" ? true : !cb.prop("checked")).change();
}

function showrdeck()
{
	for(var i = 0; i < PAGE_SIZE; i++)
	{
		var c = rdeckArr[page * PAGE_SIZE + i];
		$("#rdeck_" + i).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "").toggleClass("used", !!c && inDeck(c, deck));
	}
	applyDarkModeImages();
	$("#totalCard").html(rdeckArr.length);
	$("#pageInput").val(rdeckArr.length ? page + 1 : 0);
	$("#pageMax").text(Math.ceil(rdeckArr.length / PAGE_SIZE));
}

function changePage(x)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	if(x == "back") page = (page > 0) ? page - 1 : maxPage;
	else page = (page < maxPage) ? page + 1 : 0;
	showrdeck();
}

function gotoPage(v)
{
	var maxPage = Math.max(0, Math.ceil(rdeckArr.length / PAGE_SIZE) - 1);
	page = Math.max(0, Math.min(maxPage, (parseInt(v, 10) || 1) - 1));
	showrdeck();
}

/* ========================================================= */
/*  Add / Delete                                              */
/* ========================================================= */

var toastTimer = null;
function toast(msg)
{
	var el = document.getElementById("accToast");
	if(!el)
	{
		el = document.createElement("div");
		el.id = "accToast";
		el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);background:rgba(40,40,40,0.92);color:#fff;padding:8px 16px;border-radius:8px;z-index:10001;font-size:14px;pointer-events:none;transition:opacity .2s;max-width:80vw;";
		document.body.appendChild(el);
	}
	el.textContent = msg;
	el.style.opacity = "1";
	clearTimeout(toastTimer);
	toastTimer = setTimeout(function(){ el.style.opacity = "0"; }, 2600);
}

function addDeck(x)
{
	var c = cardById[x.alt];
	if(c) addRow(withArt(c, pendingArtKey));
}

function addRow(row)
{
	var why = limitReason(row, deck);
	if(why) { toast(why); return; }
	var bad = illegalReason(row, deck), z = zoneOf(row);
	deck[z].push(row);
	sortDeck();
	deckChanged();
	if(bad) toast("⚠ " + row[NAME] + "：" + bad);
}

function sortDeck()
{
	var cmp = deckSorter(deck);
	for(var z in deck) deck[z].sort(cmp);
}

// 帶入教主所屬教團的 3 張儀式
function addRituals()
{
	if(!deck.leader.length) return;
	factionRituals(deck.leader[0][FACTION]).forEach(function(c) { if(!limitReason(c, deck)) deck.ritual.push(c); });
	sortDeck();
	deckChanged();
}

function delDeck(zone, idx)
{
	var arr = deck[zone];
	if(idx >= arr.length) return;
	// ALT＋點牌組的卡：替換這一張的卡圖（不刪除）
	if(window.event && window.event.altKey)
	{
		openArtPicker(cardById[arr[idx][ID]], {zone: zone, index: idx});
		return;
	}
	arr.splice(idx, 1);
	deckChanged();

	// keep preview in sync with what is now under the cursor
	var img = document.getElementById(zone + "_" + idx);
	if(img) onmouseShow(img, 'deck');
}

function deckChanged()
{
	showAlldeck();
	search(true);
}

function cleardeck()
{
	if(!confirm("It will clear current deck. Are you sure?")) return;
	dataInit();
}

function dataInit()
{
	deck = {leader: [], ritual: [], main: []};
	deckChanged();
}

/* ========================================================= */
/*  Render deck                                               */
/* ========================================================= */

function renderZone(zone)
{
	var slots = document.querySelectorAll("#" + zone + "Zone img");
	for(var i = 0; i < slots.length; i++)
	{
		var c = deck[zone][i];
		$(slots[i]).attr("src", c ? cardImgSrc(c) : "img/empty.jpg").attr("alt", c ? c[ID] : "").toggleClass("illegal", !!c && !!illegalReason(c, deck));
	}
	$("#" + zone + "Count").text(deck[zone].length + " / " + ZONE_MAX[zone]).toggleClass("ok", deck[zone].length == ZONE_MAX[zone]);
}

// [[名稱, 張數], ...] (張數 0 的不列)
function breakdown(list, arr, col)
{
	return list.map(function(t) { return [t, arr.filter(function(c) { return c[col] == t; }).length]; }).filter(function(x) { return x[1]; });
}

function showAlldeck()
{
	renderZone("leader");
	renderZone("ritual");
	renderZone("main");

	var join = function(a) { return a.map(function(x) { return x[0] + " " + x[1]; }).join("　"); };
	$("#mainDetail").text([join(breakdown(TYPE_LIST, deck.main, TYPE)), join(breakdown(FACTION_LIST, deck.main, FACTION))].filter(function(s) { return s; }).join("　｜　"));

	var h = deck.leader[0], str = "點搜尋結果的教主卡來選擇";
	if(h)
	{
		var sec = secondariesOf(deck);
		str = "<b>" + escapeHtml(h[NAME]) + "</b><br>主要教團 " + chip(FACTION_HEX[h[FACTION]], h[FACTION]) + (sec.length ? "<br>附屬教團 " + sec.map(function(f) { return chip(FACTION_HEX[f], f); }).join("、") : "");
		if(factionRituals(h[FACTION]).some(function(c) { return !limitReason(c, deck); })) str += "<br><button class='small-btn' onclick='addRituals();'>帶入 " + h[FACTION] + " 儀式</button>";
	}
	$("#leaderInfo").html(str);

	var n = symbolCount(allCards(deck));
	$("#symbolStat").html("<b>符號合計</b><br>" + (SYMBOL_LIST.filter(function(s) { return n[s]; }).map(function(s) { return "<i class='tk' style='background:" + SYMBOL_HEX[s] + "'>" + s + " " + n[s] + "</i>"; }).join("") || "<span class='sub-note'>（含教主、儀式）</span>"));

	$("#deckWarn").html(deckWarnings(deck).map(function(s) { return "⚠ " + escapeHtml(s); }).join("<br>"));

	applyDarkModeImages();
	updatechart();
}

/* ========================================================= */
/*  Charts                                                    */
/* ========================================================= */

function getLegendColor()
{
	return document.body.classList.contains('dark-mode') ? '#e6e6e6' : 'rgb(0, 0, 0)';
}

function makeDoughnut(id, labels, colors)
{
	if(typeof Chart === 'undefined') return null;	// 離線時圖表省略
	return new Chart(document.getElementById(id), {
		type: 'doughnut',
		data: {
			labels: labels,
			datasets: [{ data: labels.map(function(){ return 0; }), backgroundColor: colors, hoverOffset: 4 }]
		},
		options: {
			plugins: {
				legend: { display: true, labels: { color: getLegendColor(), font: { size: 11 }, boxWidth: 12 } }
			}
		}
	});
}

const CHART_TYPES = ["信徒", "地點", "魔法"];

function buildCharts()
{
	var hex = function(list, map) { return list.map(function(t) { return map[t]; }); };
	typeobj = makeDoughnut('typeChart', CHART_TYPES, hex(CHART_TYPES, TYPE_HEX));
	factionobj = makeDoughnut('factionChart', [], []);
	symbolobj = makeDoughnut('symbolChart', [], []);
}

// 只列有張數的項目，圖例才不會擠滿
function setChart(obj, data, map)
{
	obj.data.labels = data.map(function(x) { return x[0]; });
	obj.data.datasets[0].data = data.map(function(x) { return x[1]; });
	obj.data.datasets[0].backgroundColor = data.map(function(x) { return map[x[0]]; });
	obj.update();
}

function updatechart()
{
	if(!typeobj) return;
	var n = symbolCount(allCards(deck));
	setChart(typeobj, breakdown(CHART_TYPES, deck.main, TYPE), TYPE_HEX);
	setChart(factionobj, breakdown(FACTION_LIST, deck.main, FACTION), FACTION_HEX);
	setChart(symbolobj, SYMBOL_LIST.filter(function(s) { return n[s]; }).map(function(s) { return [s, n[s]]; }), SYMBOL_HEX);
}

function updateChartsTheme()
{
	var color = getLegendColor();
	[typeobj, factionobj, symbolobj].forEach(function(obj) {
		if(obj) { obj.options.plugins.legend.labels.color = color; obj.update(); }
	});
}

/* ========================================================= */
/*  Card preview                                              */
/* ========================================================= */

var bigPicLocked = false;
(function setupBigPicAltLock(){
	function setLocked(v) {
		if(v === bigPicLocked) return;
		bigPicLocked = v;
		window.bigPicLocked = v;
		document.body.classList.toggle('bigpic-locked', v);
	}
	function sync(e) { setLocked(!!e.altKey); }
	window.addEventListener('keydown', function(e) {
		if((e.key === 'Alt' || e.keyCode === 18) && !e.ctrlKey && !e.shiftKey && !e.metaKey) e.preventDefault();
		sync(e);
	}, true);
	window.addEventListener('keyup', sync, true);
	window.addEventListener('mousemove', sync, true);
	window.addEventListener('mouseover', sync, true);
	window.addEventListener('mousedown', sync, true);
	window.addEventListener('blur', function() { setLocked(false); });
})();

var bigPicSeq = 0;
// 先放縮圖，高解析度圖載入後再換上
function setBigPic(card)
{
	var seq = ++bigPicSeq, full = cardImgSrc(card, true);
	$("#big_pic").attr("src", cardImgSrc(card)).attr("alt", card[ID]);
	if(full.indexOf(IMG_BASE) != 0) return;
	var pre = new Image();
	pre.onload = function() { if(seq == bigPicSeq) $("#big_pic").attr("src", full); };
	pre.src = full;
}

function onmouseShow(x, source)
{
	if(bigPicLocked) return;
	// 空白欄位：不影響目前預覽
	if(!x.alt) return;

	if(source == 'search') $('#cardinformation').css('margin', '150px 0px 0px 40px');
	else $('#cardinformation').css('margin', '150px 0px 0px 960px');

	var c = cardById[x.alt];
	// 記住預覽來源；牌組的卡顯示該張的卡圖與資料
	bigPicSource = source; bigPicZone = ""; bigPicIdx = -1;
	var m = source == 'deck' ? x.id.match(/^(leader|ritual|main)_(\d+)$/) : null;
	if(m && deck[m[1]][+m[2]])
	{
		bigPicZone = m[1]; bigPicIdx = +m[2];
		c = deck[m[1]][+m[2]];
	}

	$("#cardinformation").css("visibility", "visible");
	setBigPic(c);
	showInfotable(c);
}

function infoRow(label, value)
{
	return "<tr><td class='label'>" + label + "</td><td>" + value + "</td></tr>";
}

function chip(color, text)
{
	return "<i class='color-chip' style='background:" + color + "'></i>" + escapeHtml(text);
}

function showInfotable(c)
{
	var str = "";
	if(!c)
	{
		$("#infoTable").html(infoRow("卡號", "") + infoRow("卡名", "") + infoRow("種類", ""));
		return;
	}

	var art = artRow(c), arts = ALT_ART[c[ID]];
	str += infoRow("卡號", escapeHtml(c[ID]));
	str += infoRow("卡名", "<b>" + escapeHtml(c[NAME]) + "</b>");
	str += infoRow("教團", chip(FACTION_HEX[c[FACTION]], c[FACTION]));
	str += infoRow("種類", chip(TYPE_HEX[c[TYPE]], c[TYPE]) + (c[LOCTYPE] ? "・" + escapeHtml(c[LOCTYPE]) : ""));
	RANGES.forEach(function(r) { if(c[r[1]] !== "") str += infoRow(r[0], c[r[1]]); });
	if(c[SYMBOL]) str += infoRow("符號", symbolsHtml(c));
	if(arts.length > 1) str += infoRow("卡圖", escapeHtml(art === arts[0] ? "一般版" : art[2]) + "　<span class='sub-note'>（點卡圖：共 " + arts.length + " 種）</span>");

	var bad = illegalReason(c, deck);
	if(bad) str += infoRow("<span style='color:#c62828;margin-top:0px;'>限制</span>", escapeHtml(bad));

	str += "<tr><td colspan='2' style='line-height:1.7;'>" + formatText(c[TEXT]) + keywordNotes(c).map(function(k) { return "<br><span class='sub-note'>※" + escapeHtml(k) + "</span>"; }).join("") + "</td></tr>";

	var comment = "";
	try { comment = localStorage.getItem(c[ID] + COMMENT_SUFFIX) || ""; } catch(e) {}
	str += "<tr><td colspan='2'><textarea id='comment' placeholder='Comment' style='width: 270px; height: 40px; resize: vertical; vertical-align: middle;'>" + escapeHtml(comment) + "</textarea>" +
		"<button style='vertical-align: middle; margin-left: 6px;' onclick=\"setComment('" + c[ID] + "')\">更新</button>" +
		"<span id='commentMsg' style='font-size: 12px; color: #2e7d32; margin: 0 0 0 6px;'></span></td></tr>";

	$("#infoTable").html(str);
}

function setComment(id)
{
	try {
		var v = $("#comment").val();
		if(v != "") localStorage.setItem(id + COMMENT_SUFFIX, v);
		else localStorage.removeItem(id + COMMENT_SUFFIX);
		$("#commentMsg").text(v != "" ? "已儲存" : "已刪除");
	} catch(e) {
		$("#commentMsg").text("Failed");
	}
}

/* ========================================================= */
/*  Popup windows                                             */
/* ========================================================= */

function showPopup(containerId)
{
	var el = document.getElementById(containerId);
	el.style.display = "block";
	window.onmousedown = function(e) {
		if(e.target == el) el.style.display = "none";
	};
}

function openWindow(x)
{
	if(x == "view")
	{
		showDeckView();
		showPopup("window-container");
	}
	else
	{
		showList();
		showPopup("window-container-list");
	}
}

function viewRow(title, arr, w, h)
{
	var s = "<div class='view-row'><span class='view-title'>" + title + " (" + arr.length + ")</span>";
	for(var i = 0; i < arr.length; i++)
	{
		s += "<img width='" + w + "px' height='" + h + "px' src='" + cardImgSrc(arr[i]) + "' alt='' title='" + escapeHtml(deckCardId(arr[i]) + " " + arr[i][NAME]) + "'>";
	}
	return s + "</div>";
}

function showDeckView()
{
	var str = "";
	var title = $("#selectDeck").val() || "";
	if(title) str += "<div style='font-size:20px;font-weight:bold;margin-bottom:8px;'>" + escapeHtml(title) + "</div>";
	str += "<div style='display:flex;gap:30px;'>" + viewRow("教主", deck.leader, 172, 240) + viewRow("儀式", deck.ritual, 172, 240) + "</div>";
	str += viewRow("主牌組", deck.main, 143, 200);
	$("#deckView").html(str);
}

function listTable(title, arr)
{
	if(!arr.length) return "";
	return "<br><b>" + title + " (" + arr.length + ")</b><br><br><table>" + arr.map(function(c) {
		return "<tr><td style='width: 80px;'>" + escapeHtml(c[ID]) + "</td><td style='width: 150px;'>" + escapeHtml(c[NAME]) + "</td><td>" + escapeHtml(c[FACTION]) + "</td></tr>";
	}).join("") + "</table>";
}

function showList()
{
	var of = function(t) { return listTable(t, deck.main.filter(function(c) { return c[TYPE] == t; })); };
	$("#decklist").html("<button class='small-btn' onclick='copyTextList(this);'>複製文字牌表</button><table><tr><td style='vertical-align: top;'>" +
		listTable("教主", deck.leader) + listTable("儀式", deck.ritual) + of("信徒") +
		"</td><td style='vertical-align: top; padding-left: 60px;'>" + of("地點") + of("魔法") + "</td></tr></table>");
}

// 文字牌表 (Load code 與「控訴-卡牌查詢與組牌」的匯入都讀得回來)
function buildTextList()
{
	return [["教主", deck.leader], ["儀式", deck.ritual], ["主牌組", deck.main]].filter(function(z) { return z[1].length; }).map(function(z) {
		return z[0] + "（" + z[1].length + "）\n" + z[1].map(function(c) { return "· " + c[NAME] + "（" + ALT_ART[c[ID]][0][1] + "）"; }).join("\n");
	}).join("\n\n");
}

function copyTextList(btn)
{
	var ta = document.createElement("textarea");
	ta.value = buildTextList();
	btn.parentNode.appendChild(ta);
	ta.select();
	document.execCommand("copy");
	ta.parentNode.removeChild(ta);
	btn.textContent = "已複製";
}

/* ========================================================= */
/*  Deck code / save / load                                   */
/* ========================================================= */

function buildCode() { return buildDeckCode(deck); }

function applyCode(text)
{
	var r = parseCode(text);
	deck = {leader: r.leader, ritual: r.ritual, main: r.main};
	sortDeck();
	deckChanged();
	var msg = loadMessage(r);
	if(msg) toast(msg);
	return r;
}

function openCodeWindow()
{
	$("#textCode").val(buildCode());
	$("#deckTitle").val($("#selectDeck").val() || $("#deckTitle").val() || "Simple Deck");
	$("#deckStr").html("&emsp;");
	showPopup("window-container-code");
}

function loadFromCode()
{
	var r = applyCode($("#textCode").val());
	$("#deckStr").text("Deck code loaded. " + loadMessage(r));
}

function downloadDeck()
{
	var content = buildCode();
	$("#textCode").val(content);
	var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', ($("#deckTitle").val() || "deck") + ".csv");
	a.click();
}

function readSingleFile(evt)
{
	var f = evt.target.files[0];
	if(!f) { alert("Failed to load file"); return; }
	$("#deckTitle").val(f.name.replace(/\.(csv|txt|json)$/i, ""));
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCode").val(e.target.result);
		applyCode(e.target.result);
		$("#deckStr").html("Deck file loaded.");
	};
	r.readAsText(f);
	$("#fileinput").val("");
}

function copyClipboard()
{
	var t = document.querySelector('#textCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#deckStr").html("Deck code copied!");
}

function saveDeckNameList()
{
	try { localStorage.setItem(DECK_LIST_KEY, JSON.stringify(deckNamelist)); } catch(e) {}
}

function onloaddeck()
{
	try {
		deckNamelist = JSON.parse(localStorage.getItem(DECK_LIST_KEY)) || [];
	} catch(e) {
		deckNamelist = [];
	}
	updateDecklist("");
}

function updateDecklist(select)
{
	var str = "<option value=''>--Select Deck--</option>";
	for(var i = 0; i < deckNamelist.length; i++)
	{
		var n = escapeHtml(deckNamelist[i]);
		str += "<option value='" + n + "'" + (select == deckNamelist[i] ? " selected" : "") + ">" + n + "</option>";
	}
	$("#selectDeck").html(str);
}

function selectDeck()
{
	var name = $("#selectDeck").val();
	if(!name) { dataInit(); return; }
	var code = "";
	try { code = localStorage.getItem(DECK_KEY_PREFIX + name) || ""; } catch(e) {}
	applyCode(code);
}

function addDecklist()
{
	var title = $.trim($("#deckTitle").val());
	if(title == "") { alert("Do not set empty string as title."); return; }

	var exists = deckNamelist.indexOf(title) != -1;
	if(exists && !confirm("Deck exist. Do you want to overwrite it?")) return;

	applyCode($("#textCode").val());
	try { localStorage.setItem(DECK_KEY_PREFIX + title, buildCode()); } catch(e) { alert("Failed to save deck."); return; }
	if(!exists) deckNamelist.push(title);
	saveDeckNameList();
	updateDecklist(title);
	$("#deckStr").html("Deck has been added.");
}

function deletedecklist()
{
	var name = $("#selectDeck").val();
	if(!name) return;
	if(!confirm("It will delete this deck. Are you sure?")) return;
	try { localStorage.removeItem(DECK_KEY_PREFIX + name); } catch(e) {}
	var idx = deckNamelist.indexOf(name);
	if(idx != -1) deckNamelist.splice(idx, 1);
	saveDeckNameList();
	updateDecklist("");
	dataInit();
}

function resetAllDecks()
{
	if(!confirm("Delete ALL saved decks? This cannot be undone.")) return;
	for(var i = 0; i < deckNamelist.length; i++)
	{
		try { localStorage.removeItem(DECK_KEY_PREFIX + deckNamelist[i]); } catch(e) {}
	}
	deckNamelist = [];
	saveDeckNameList();
	updateDecklist("");
	$("#deckStr").html("All saved decks were deleted.");
}

/* ========================================================= */
/*  Comment manager                                           */
/* ========================================================= */

function collectCurrentComments()
{
	var obj = {};
	try {
		for(var i = 0; i < localStorage.length; i++)
		{
			var k = localStorage.key(i);
			if(k && k.length > COMMENT_SUFFIX.length && k.slice(-COMMENT_SUFFIX.length) == COMMENT_SUFFIX)
			{
				obj[k.slice(0, -COMMENT_SUFFIX.length)] = localStorage.getItem(k);
			}
		}
	} catch(e) {}
	return obj;
}

function openCommentManager()
{
	$("#textCommentCode").val(JSON.stringify(collectCurrentComments(), null, 2));
	$("#commentStr").html("&emsp;");
	showPopup("window-container-comment");
}

function applyCommentText()
{
	var obj;
	try { obj = JSON.parse($("#textCommentCode").val()); } catch(e) { $("#commentStr").html("Invalid JSON."); return; }
	var n = 0;
	for(var k in obj)
	{
		if(!cardById[k]) continue;
		try {
			if(obj[k]) localStorage.setItem(k + COMMENT_SUFFIX, String(obj[k]));
			else localStorage.removeItem(k + COMMENT_SUFFIX);
			n++;
		} catch(e) {}
	}
	$("#commentStr").html(n + " comment(s) applied.");
}

function downloadCommentBlob()
{
	var content = JSON.stringify(collectCurrentComments(), null, 2);
	var blob = new Blob([content], { type: "text/plain;charset=utf-8;" });
	var a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.setAttribute('download', "accusation_comment.json");
	a.click();
}

function copyCommentClipboard()
{
	var t = document.querySelector('#textCommentCode');
	t.select();
	try {
		if(navigator.clipboard) navigator.clipboard.writeText(t.value);
		else document.execCommand('copy');
	} catch(e) { document.execCommand('copy'); }
	$("#commentStr").html("Comment copied!");
}

function readSingleCommentFile(evt)
{
	var f = evt.target.files[0];
	if(!f) return;
	var r = new FileReader();
	r.onload = function(e) {
		$("#textCommentCode").val(e.target.result);
		applyCommentText();
	};
	r.readAsText(f);
	$("#commentFileinput").val("");
}

function resetAllComments()
{
	if(!confirm("Delete ALL comments? This cannot be undone.")) return;
	var obj = collectCurrentComments();
	for(var k in obj)
	{
		try { localStorage.removeItem(k + COMMENT_SUFFIX); } catch(e) {}
	}
	$("#textCommentCode").val("{}");
	$("#commentStr").html("All comments were deleted.");
}

/* ========================================================= */
/*  Dark mode                                                 */
/* ========================================================= */

function updateDarkModeButton()
{
	var btn = document.getElementById('darkModeToggle');
	if(btn) btn.textContent = document.body.classList.contains('dark-mode') ? '☀ Light' : '🌙 Dark';
}

function swapImageForDarkMode(img, isDark)
{
	var src = img.getAttribute('src');
	if(!src || src.indexOf("img/") != 0) return;
	var pairs = [["empty.jpg", "empty_black.jpg"], ["cancel_icon.png", "cancel_icon_black.png"], ["larrow.png", "larrow_black.png"], ["rarrow.png", "rarrow_black.png"]];
	for(var i = 0; i < pairs.length; i++)
	{
		if(isDark && src == "img/" + pairs[i][0]) { img.setAttribute('src', "img/" + pairs[i][1]); return; }
		if(!isDark && src == "img/" + pairs[i][1]) { img.setAttribute('src', "img/" + pairs[i][0]); return; }
	}
}

function applyDarkModeImages()
{
	var isDark = document.body.classList.contains('dark-mode');
	var imgs = document.getElementsByTagName('img');
	for(var i = 0; i < imgs.length; i++) swapImageForDarkMode(imgs[i], isDark);
}

function toggleDarkMode()
{
	document.body.classList.toggle('dark-mode');
	var isDark = document.body.classList.contains('dark-mode');
	try { localStorage.setItem(DARK_KEY, isDark ? '1' : '0'); } catch(e) {}
	updateDarkModeButton();
	updateChartsTheme();
	applyDarkModeImages();
}

/* ========================================================= */
/*  About                                                     */
/* ========================================================= */

function showVersion()
{
	var str = "";
	str += "控訴 Accusation Deck Builder\n";
	str += "(based on WIXOSS_deckeditor by ZZZ)\n";
	str += "\n";
	str += "20261222 v1.00\n";
	str += "1.First release.\n";
	str += "2.收錄 " + cardData.length + " 張卡 (8 個教團＋放逐者) 與異畫\n";
	str += "3.search/index.html：卡片搜尋＋組牌 (可安裝成 App)，牌組與本頁共用\n";
	str += "\n";
	str += "卡片資料／卡圖: 控訴-卡牌查詢與組牌 (作者：羊肝)\n";
	str += "卡牌圖像與遊戲內容版權屬原權利人所有\n";

	alert(str);
}

/* ========================================================= */
/*  異畫切換: ALT_ART                                          */
/* ========================================================= */
/* 牌組列是 cardData 的複本：ART 欄記版本卡號 (例: CRO-01a)。
 * 存檔／Deck Code 寫版本卡號，註解以原卡號存取。 */
function cardArts(card)
{
	return ALT_ART[card[ID]].map(function(a) {
		return {key: a[0], src: cardImgSrc(withArt(card, a[0])), label: a[0] == card[ID] ? "一般版" : a[2]};
	});
}

// 預覽大圖：記住預覽來自哪裡（牌組的話點大圖＝替換那一張）
var bigPicSource = "", bigPicZone = "", bigPicIdx = -1;

function onBigPicClick(x)
{
	if(!x || !x.alt) return;
	var c = cardById[x.alt];
	if(!c) return;
	if(bigPicSource == "deck" && bigPicZone)
	{
		var arr = deck[bigPicZone];
		if(arr[bigPicIdx] && arr[bigPicIdx][ID] == c[ID]) { openArtPicker(c, {zone: bigPicZone, index: bigPicIdx}); return; }
	}
	if(cardArts(c).length <= 1) { addDeck(x); return; }
	openArtPicker(c, null);
}

function deckCopies(card)
{
	var out = [];
	for(var z in deck) deck[z].forEach(function(r, i) { if(r[ID] == card[ID]) out.push({zone: z, index: i}); });
	return out;
}


// 每張卡限 1 張：已在牌組裡就替換卡圖，不在就以選的卡圖加入
function openArtPicker(card, replace)
{
	closeArtPicker();
	if(!replace) replace = deckCopies(card)[0] || null;
	var arts = cardArts(card);
	var current = replace ? deckCardId(deck[replace.zone][replace.index]) : "";
	var ov = document.createElement("div");
	ov.id = "artPicker";
	ov.setAttribute("style", "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;padding:16px;box-sizing:border-box;");
	ov.innerHTML = '<div style="width:100%;max-width:1100px;display:flex;align-items:center;gap:12px;color:#fff;margin-bottom:10px;">' +
		'<b style="font-size:18px;flex:1;color:#fff;">' + escapeHtml(card[ID] + "　" + card[NAME]) + '　共 ' + arts.length + ' 種卡圖</b>' +
		'<button type="button" id="artPickerClose" style="font-size:16px;height:auto;padding:4px 14px;">✕</button></div>' +
		'<div style="color:#ddd;font-size:13px;width:100%;max-width:1100px;margin-bottom:8px;">' + (replace ? '點選卡圖即替換牌組裡的這張卡。' : '點選卡圖即以該卡圖加入牌組。') + '點背景或按 Esc 關閉。</div>' +
		'<div style="width:100%;max-width:1100px;flex:1;overflow:auto;display:flex;flex-wrap:wrap;gap:14px;align-content:start;">' +
		arts.map(function(a) {
			return '<div class="artPickerItem" data-art="' + escapeHtml(a.key) + '" style="cursor:pointer;background:#222;border-radius:8px;padding:6px;text-align:center;width:min(332px,44vw);box-sizing:border-box;' + (a.key == current ? 'outline:3px solid #f0c040;outline-offset:-3px;' : '') + '">' +
				'<img src="' + escapeHtml(a.src) + '" alt="" style="width:100%;border-radius:12px;display:block;box-sizing:border-box;">' +
				'<div style="color:#fff;font-size:13px;margin-top:4px;">' + escapeHtml(a.label) + (a.key == current ? '（目前）' : '') + '</div></div>';
		}).join("") + '</div>';
	document.body.appendChild(ov);
	ov.addEventListener("click", function(e) {
		if(e.target === ov || e.target.id == "artPickerClose") { closeArtPicker(); return; }
		var item = e.target.closest(".artPickerItem");
		if(!item) return;
		var key = item.getAttribute("data-art");
		if(replace) { deck[replace.zone][replace.index] = withArt(card, key); showAlldeck(); }
		else
		{
			pendingArtKey = key;
			try { addDeck({alt: card[ID]}); } finally { pendingArtKey = null; }
		}
		closeArtPicker();
	});
	document.addEventListener("keydown", artPickerKey);
}

var pendingArtKey = null;

function artPickerKey(e) { if(e.key == "Escape") closeArtPicker(); }

function closeArtPicker()
{
	var ov = document.getElementById("artPicker");
	if(ov) ov.parentNode.removeChild(ov);
	document.removeEventListener("keydown", artPickerKey);
}
