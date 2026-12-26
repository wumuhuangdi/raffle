/* ============================================================
   年会大屏抽奖系统 —— 抽奖逻辑
   用到的知识点：数组方法、定时器、DOM 操作、
   addEventListener 事件绑定、classList 切换、闭包
   ============================================================ */

/* ---------- 1. 基础数据 ---------- */

var STORAGE_KEY = "raffle-state-v1";

// 奖项配置：id 用于下拉框 value 与结果分组，count 为默认人数
var PRIZES = [
  { id: "first", name: "一等奖", count: 1 },
  { id: "second", name: "二等奖", count: 2 },
  { id: "third", name: "三等奖", count: 3 },
  { id: "lucky", name: "幸运奖", count: 5 }
];

// 默认参与名单：人员名单先用 JS 数组写死
var DEFAULT_NAMES = [
  "张伟", "王芳", "李娜", "刘洋", "陈静", "杨帆", "赵磊", "黄敏",
  "周杰", "吴婷", "徐强", "孙丽", "胡军", "朱琳", "高翔", "林雪",
  "何勇", "郭燕", "马超", "罗娟", "梁宇", "宋佳", "郑凯", "谢颖",
  "韩磊", "唐悦", "冯涛", "于洁", "董鹏", "萧然", "程远", "曹萌"
];

var state = {
  names: DEFAULT_NAMES.slice(),          // 参与人员
  counts: { first: 1, second: 2, third: 3, lucky: 5 }, // 各奖项人数
  exclude: true,                         // 是否排除已中奖人员
  results: { first: [], second: [], third: [], lucky: [] } // 中奖结果
};

var timer = null;          // 滚动定时器编号（全局变量）
var currentPrizeId = "first";
var lastRollCard = null;   // 当前高亮的卡片
var clearConfirmTimer = null;

/* ---------- 2. 元素引用 ---------- */

var stagePrize = document.getElementById("stagePrize");
var stageName = document.getElementById("stageName");
var stageSub = document.getElementById("stageSub");
var wall = document.getElementById("wall");
var wallCount = document.getElementById("wallCount");
var prizeSelect = document.getElementById("prizeSelect");
var drawBtn = document.getElementById("drawBtn");
var configBtn = document.getElementById("configBtn");
var resultBtn = document.getElementById("resultBtn");
var configModal = document.getElementById("configModal");
var resultModal = document.getElementById("resultModal");
var nameInput = document.getElementById("nameInput");
var nameCountTip = document.getElementById("nameCountTip");
var countGrid = document.getElementById("countGrid");
var excludeSwitch = document.getElementById("excludeSwitch");
var saveConfigBtn = document.getElementById("saveConfigBtn");
var resultBody = document.getElementById("resultBody");
var clearResultBtn = document.getElementById("clearResultBtn");
var toastEl = document.getElementById("toast");

/* ---------- 3. 工具函数 ---------- */

function getPrize(id) {
  for (var i = 0; i < PRIZES.length; i++) {
    if (PRIZES[i].id === id) return PRIZES[i];
  }
  return PRIZES[0];
}

// 所有已中奖姓名（去重）
function allWinners() {
  var list = [];
  PRIZES.forEach(function (p) {
    state.results[p.id].forEach(function (name) {
      if (list.indexOf(name) === -1) list.push(name);
    });
  });
  return list;
}

// 当前抽奖池：排除已中奖人员时，从名单中剔除已中奖者
function poolOf() {
  if (!state.exclude) return state.names.slice();
  var won = allWinners();
  var pool = [];
  state.names.forEach(function (name) {
    if (won.indexOf(name) === -1) pool.push(name);
  });
  return pool;
}

// 某奖项剩余名额
function remainingOf(prizeId) {
  var left = state.counts[prizeId] - state.results[prizeId].length;
  return left > 0 ? left : 0;
}

// 轻提示
var toastTimer = null;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toastEl.classList.remove("show");
  }, 2200);
}

// 弹窗显隐：用 classList 切换 .hide
function openModal(el) {
  el.classList.remove("hide");
  el.setAttribute("aria-hidden", "false");
}

function closeModal(el) {
  el.classList.add("hide");
  el.setAttribute("aria-hidden", "true");
  if (el === resultModal) resetClearConfirm();
}

/* ---------- 4. 本地存储（刷新页面后配置与结果仍在） ---------- */

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    /* 本地存储不可用时忽略，不影响抽奖 */
  }
}

function restoreState() {
  var saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (e) {
    saved = null;
  }
  if (!saved || typeof saved !== "object") return;

  if (Array.isArray(saved.names) && saved.names.length > 0) {
    var names = [];
    saved.names.forEach(function (n) {
      if (typeof n === "string" && n && names.indexOf(n) === -1) names.push(n);
    });
    if (names.length > 0) state.names = names;
  }
  if (saved.counts && typeof saved.counts === "object") {
    PRIZES.forEach(function (p) {
      var v = parseInt(saved.counts[p.id], 10);
      if (!isNaN(v) && v >= 0) state.counts[p.id] = v;
    });
  }
  if (typeof saved.exclude === "boolean") state.exclude = saved.exclude;
  if (saved.results && typeof saved.results === "object") {
    PRIZES.forEach(function (p) {
      if (Array.isArray(saved.results[p.id])) {
        state.results[p.id] = saved.results[p.id].filter(function (n) {
          return state.names.indexOf(n) !== -1;
        });
      }
    });
  }
}

/* ---------- 5. 渲染：照片墙 / 奖项下拉框 / 大屏 ---------- */

function findCard(name) {
  var cards = wall.querySelectorAll(".card");
  for (var i = 0; i < cards.length; i++) {
    if (cards[i].dataset.name === name) return cards[i];
  }
  return null;
}

function renderWall() {
  var won = allWinners();
  wall.innerHTML = "";
  state.names.forEach(function (name) {
    var card = document.createElement("div");
    card.className = "card";
    card.dataset.name = name;

    var avatar = document.createElement("div");
    avatar.className = "card-avatar";
    avatar.textContent = name.charAt(0);

    var nameEl = document.createElement("div");
    nameEl.className = "card-name";
    nameEl.textContent = name;

    var flag = document.createElement("span");
    flag.className = "card-flag";
    flag.textContent = "已中奖";

    card.appendChild(avatar);
    card.appendChild(nameEl);
    card.appendChild(flag);

    if (won.indexOf(name) !== -1) card.classList.add("win");
    wall.appendChild(card);
  });
  updateWallCount();
}

function updateWallCount() {
  wallCount.textContent = "共 " + state.names.length + " 人 · 待抽 " + poolOf().length + " 人";
}

function renderPrizeSelect() {
  prizeSelect.innerHTML = "";
  PRIZES.forEach(function (p) {
    var opt = document.createElement("option");
    opt.value = p.id;
    var left = remainingOf(p.id);
    opt.textContent = p.name + " · " + (left > 0 ? "剩 " + left + " 名" : "已抽完");
    prizeSelect.appendChild(opt);
  });
  prizeSelect.value = currentPrizeId;
}

function renderStageIdle() {
  var prize = getPrize(currentPrizeId);
  var left = remainingOf(prize.id);
  stagePrize.textContent = prize.name + " · " + (left > 0 ? "剩余 " + left + " 名" : "已抽完");
  stageName.textContent = "点击「开始抽奖」";
  stageName.classList.remove("is-rolling", "is-win", "is-multi");
  stageSub.textContent = "共 " + state.names.length + " 位同事参与 · 抽奖池剩余 " + poolOf().length + " 人";
}

function renderAll() {
  renderWall();
  renderPrizeSelect();
  renderStageIdle();
  saveState();
}

/* ---------- 6. 抽奖：定时器启动 → 名字滚动 → 定时器停止 ---------- */

// 每 80 毫秒切换一次高亮卡片与中央名字
function showRollName(name) {
  if (lastRollCard) lastRollCard.classList.remove("rolling");
  var card = findCard(name);
  if (card) {
    card.classList.add("rolling");
    lastRollCard = card;
  }
  stageName.textContent = name;
}

function startRolling() {
  var prize = getPrize(currentPrizeId);
  var left = remainingOf(prize.id);
  if (left <= 0) {
    toast("「" + prize.name + "」名额已抽完，请选择其他奖项");
    return;
  }
  var pool = poolOf();
  if (pool.length === 0) {
    toast("抽奖池已无人可抽，请在「抽奖结果」中删除中奖者或调整配置");
    return;
  }

  timer = setInterval(function () {
    var k = Math.floor(Math.random() * pool.length);
    showRollName(pool[k]);
  }, 80);

  drawBtn.classList.add("is-running");
  drawBtn.textContent = "暂停";
  prizeSelect.disabled = true;
  stagePrize.textContent = prize.name + " · 抽取中";
  stageName.classList.remove("is-win", "is-multi");
  stageName.classList.add("is-rolling");
  stageSub.textContent = "正在抽取，按空格键或点击「暂停」定格";
}

function stopRolling() {
  clearInterval(timer);
  timer = null;

  if (lastRollCard) lastRollCard.classList.remove("rolling");
  lastRollCard = null;

  drawBtn.classList.remove("is-running");
  drawBtn.textContent = "开始抽奖";
  prizeSelect.disabled = false;
  stageName.classList.remove("is-rolling");

  drawWinners();
}

// 停止滚动后：从抽奖池中抽出该奖项剩余名额
function drawWinners() {
  var prize = getPrize(currentPrizeId);
  var left = remainingOf(prize.id);

  var pool = poolOf().slice();  // 复制一份作为本轮候选
  var winCount = Math.min(left, pool.length);
  var winners = [];

  for (var i = 0; i < winCount; i++) {
    var k = Math.floor(Math.random() * pool.length);
    winners.push(pool[k]);
    pool.splice(k, 1);          // 抽中者移出本轮候选
  }
  winners.forEach(function (name) {
    state.results[prize.id].push(name);  // 中奖结果追加记录
  });

  renderWall();
  renderPrizeSelect();
  saveState();

  if (winners.length === 0) {
    renderStageIdle();
    toast("抽奖池人数不足，未能抽出中奖者");
    return;
  }

  stagePrize.textContent = prize.name + " · 已抽 " + state.results[prize.id].length + " / " + state.counts[prize.id] + " 名";
  stageName.textContent = winners.join("、");   // 多个中奖名字拼接展示
  stageName.classList.add("is-win");
  if (winners.join("、").length > 5) stageName.classList.add("is-multi");
  stageSub.textContent = "恭喜以上 " + winners.length + " 位同事获得「" + prize.name + "」";

  if (winners.length < left) {
    toast("抽奖池人数不足，仅抽出 " + winners.length + " 名");
  }
  updateWallCount();
}

function toggleDraw() {
  if (timer) {
    stopRolling();
  } else {
    startRolling();
  }
}

/* ---------- 7. 抽奖配置弹窗 ---------- */

function parseNames(text) {
  var parts = text.split(/[\s,，、;；]+/);
  var names = [];
  parts.forEach(function (part) {
    var name = part.trim();
    if (name && names.indexOf(name) === -1) names.push(name);
  });
  return names;
}

function updateNameCountTip() {
  var names = parseNames(nameInput.value);
  nameCountTip.textContent = "当前 " + names.length + " 人（已去重）";
}

function renderCountGrid() {
  countGrid.innerHTML = "";
  PRIZES.forEach(function (p) {
    var item = document.createElement("div");
    item.className = "count-item";

    var label = document.createElement("span");
    label.className = "count-name";
    label.textContent = p.name;

    var input = document.createElement("input");
    input.type = "number";
    input.className = "count-input";
    input.min = "0";
    input.max = "99";
    input.value = state.counts[p.id];
    input.dataset.prize = p.id;
    input.setAttribute("aria-label", p.name + "人数");

    item.appendChild(label);
    item.appendChild(input);
    countGrid.appendChild(item);
  });
}

function openConfig() {
  nameInput.value = state.names.join("\n");
  updateNameCountTip();
  renderCountGrid();
  excludeSwitch.checked = state.exclude;
  openModal(configModal);
}

function saveConfig() {
  var names = parseNames(nameInput.value);
  if (names.length === 0) {
    toast("请至少填写一位参与人员");
    nameInput.focus();
    return;
  }

  var newCounts = {};
  var inputs = countGrid.querySelectorAll(".count-input");
  for (var i = 0; i < inputs.length; i++) {
    var input = inputs[i];
    var v = parseInt(input.value, 10);
    if (isNaN(v) || v < 0) v = 0;
    if (v > 99) v = 99;
    newCounts[input.dataset.prize] = v;
  }
  PRIZES.forEach(function (p) {
    if (typeof newCounts[p.id] !== "number") newCounts[p.id] = state.counts[p.id];
  });

  state.names = names;
  state.counts = newCounts;
  state.exclude = excludeSwitch.checked;

  // 被移出名单的人，其已有中奖记录一并清除
  PRIZES.forEach(function (p) {
    state.results[p.id] = state.results[p.id].filter(function (n) {
      return state.names.indexOf(n) !== -1;
    });
  });

  renderAll();
  closeModal(configModal);
  toast("配置已保存");
}

/* ---------- 8. 抽奖结果弹窗 ---------- */

function resetClearConfirm() {
  clearTimeout(clearConfirmTimer);
  clearConfirmTimer = null;
  clearResultBtn.textContent = "清空全部结果";
}

function renderResultBody() {
  resultBody.innerHTML = "";
  PRIZES.forEach(function (p) {
    var winners = state.results[p.id];

    var group = document.createElement("section");
    group.className = "result-group";

    var head = document.createElement("div");
    head.className = "result-head";
    var h4 = document.createElement("h4");
    h4.textContent = p.name;
    var rule = document.createElement("span");
    rule.className = "result-rule";
    var total = document.createElement("span");
    total.className = "result-total";
    total.textContent = "已抽 " + winners.length + " / " + state.counts[p.id] + " 名";
    head.appendChild(h4);
    head.appendChild(rule);
    head.appendChild(total);
    group.appendChild(head);

    if (winners.length === 0) {
      var empty = document.createElement("p");
      empty.className = "result-empty";
      empty.textContent = winners.length === 0 ? "暂未抽奖" : "";
      group.appendChild(empty);
    } else {
      var tags = document.createElement("div");
      tags.className = "result-tags";
      winners.forEach(function (name) {
        var tag = document.createElement("button");
        tag.type = "button";
        tag.className = "winner-tag";
        tag.textContent = name;
        tag.title = "点击移除该中奖者，此同事将重新回到抽奖池";
        // 闭包“记住”要删除的名字
        tag.addEventListener("click", function (n) {
          return function () { removeWinner(p.id, n); };
        }(name));
        tags.appendChild(tag);
      });
      group.appendChild(tags);
    }
    resultBody.appendChild(group);
  });
}

// 移除某奖项中的一个中奖者：该人重新回到抽奖池
function removeWinner(prizeId, name) {
  var list = state.results[prizeId];
  var idx = list.indexOf(name);
  if (idx === -1) return;
  list.splice(idx, 1);        // 从结果数组中删除
  renderResultBody();
  renderAll();
  toast("已将「" + name + "」移出" + getPrize(prizeId).name + "名单，并放回抽奖池");
}

function openResults() {
  renderResultBody();
  resetClearConfirm();
  openModal(resultModal);
}

function clearAllResults() {
  var hasAny = false;
  PRIZES.forEach(function (p) {
    if (state.results[p.id].length > 0) hasAny = true;
  });
  if (!hasAny) {
    toast("当前没有可清空的抽奖结果");
    return;
  }
  if (!clearConfirmTimer) {
    clearConfirmBtnText();
    clearConfirmTimer = setTimeout(resetClearConfirm, 3000);
    return;
  }
  resetClearConfirm();
  PRIZES.forEach(function (p) {
    state.results[p.id] = [];
  });
  renderResultBody();
  renderAll();
  toast("已清空全部抽奖结果");
}

function clearConfirmBtnText() {
  clearResultBtn.textContent = "再点一次确认清空";
}

/* ---------- 9. 事件绑定（全部通过 addEventListener） ---------- */

drawBtn.addEventListener("click", toggleDraw);

prizeSelect.addEventListener("change", function () {
  currentPrizeId = prizeSelect.value;
  if (!timer) renderStageIdle();
});

configBtn.addEventListener("click", openConfig);
resultBtn.addEventListener("click", openResults);
saveConfigBtn.addEventListener("click", saveConfig);
clearResultBtn.addEventListener("click", clearAllResults);

nameInput.addEventListener("input", updateNameCountTip);

// 弹窗关闭：遮罩与关闭按钮（均可带 data-close 属性）
var closeEls = document.querySelectorAll("[data-close]");
for (var c = 0; c < closeEls.length; c++) {
  closeEls[c].addEventListener("click", function () {
    var id = this.getAttribute("data-close");
    var modal = document.getElementById(id);
    if (modal) closeModal(modal);
  });
}

// 空格键：代替按钮控制开始与暂停；Esc 关闭弹窗
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    if (!configModal.classList.contains("hide")) closeModal(configModal);
    if (!resultModal.classList.contains("hide")) closeModal(resultModal);
    return;
  }
  if (e.code !== "Space" && e.key !== " ") return;

  var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
  if (tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable) return;
  if (!configModal.classList.contains("hide") || !resultModal.classList.contains("hide")) return;

  e.preventDefault();
  toggleDraw();
});

/* ---------- 10. 初始化 ---------- */

restoreState();
renderWall();
renderPrizeSelect();
renderStageIdle();
