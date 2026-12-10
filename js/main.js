/* =========================================================================
   锋木读书会 · 电子社团谱
   main.js — 叶子布局 + 数据渲染 + 交互
   -------------------------------------------------------------------------
   数据来源有两种，按“渐进增强”处理：

   ① 首选：data/index/cohorts.json + data/people/*.json
      通过 fetch 加载，成功后会重建叶子、届别标签和届别卡。
      —— GitHub Pages / 本地 http 服务器下走这条路。

   ② 降级：index.html 里已经写好的静态叶子与届别卡
      file:// 直接双击打开时 fetch 会被浏览器拦截，
      这时页面保留静态内容，功能照常可用（只是不会自动更新人数）。

   布局算法本身与数据无关：只要给每届一组“叶轴”和人数，
   它就能把叶子沿枝条铺开。
   ========================================================================= */

(function () {
  "use strict";

  /* =======================================================================
     A-1. 基础常量
     ======================================================================= */

  // 枫叶轮廓：11 裂片的风格化枫叶，所有叶子共用这一条路径
  var LEAF_PATH =
    "M50 2 C52 10 55 16 57 22 L64 17 C66 24 66 30 64 35 L78 27 C76 36 82 40 88 42 " +
    "C82 48 76 52 70 55 L80 64 C72 66 66 66 60 64 L63 76 C58 73 54 70 51 66 " +
    "L50 96 L49 66 C46 70 42 73 37 76 L40 64 C34 66 28 66 20 64 L30 55 " +
    "C24 52 18 48 12 42 C18 40 24 36 22 27 L36 35 C34 30 34 24 36 17 L43 22 " +
    "C45 16 48 10 50 2 Z";

  // 叶脉
  var VEIN_PATH =
    "M50 88 L50 34 M50 60 L35 46 M50 66 L66 50 M50 74 L38 66 " +
    "M50 70 L62 60 M50 50 L40 40 M50 46 L59 37";

  // 三种秋色循环使用，避免同一枝上全是同一种红
  var TONES = ["red", "ember", "gold"];

  /* 每届的“叶轴”：直接对应 SVG 里画出来的枝条端点（百分比坐标）。
     叶子沿这些线段分布，才会像长在枝上，而不是飘在枝外。
     a = 靠近树干的一端，b = 枝梢。

     注意：这里只是“降级默认值”，用于 file:// 预览或数据加载失败。
     真正运行时会被 data/index/cohorts.json 里的 branches 覆盖。 */
  var cohortBranches = {
    "2019": {
      total: 12,
      sizeBase: 54,
      spread: 4,
      branches: [
        { a: [40, 61], b: [21.1, 36.3] },
        { a: [32, 59], b: [28.9, 49.5] },
        { a: [27.3, 54.4], b: [18.2, 35.9] },
        { a: [21.1, 36.3], b: [20, 30.7] }
      ]
    },
    "2020": {
      total: 21,
      sizeBase: 48,
      spread: 4,
      branches: [
        { a: [62, 58], b: [83.1, 37.8] },
        { a: [71.1, 56.3], b: [74.2, 46.1] },
        { a: [78.9, 48.3], b: [86.4, 32.4] },
        { a: [81.1, 43.7], b: [77.3, 34.6] }
      ]
    },
    "2021": {
      total: 34,
      sizeBase: 44,
      spread: 7,
      branches: [
        { a: [50.6, 48], b: [49.8, 21.7] },
        { a: [50, 42], b: [43.5, 32.2] },
        { a: [49.8, 33.2], b: [57.6, 24.6] },
        { a: [49.8, 24.4], b: [44.5, 17.3] },
        { a: [49.8, 24.4], b: [55.6, 18.3] }
      ]
    }
  };


  /* =======================================================================
     A-2. 布局算法
     ======================================================================= */

  /**
   * 确定性伪随机：同一个 i 永远得到同一个值。
   * 用 Math.random 会导致每次刷新叶子的位置都变，视觉上会“跳”。
   */
  function noise(i) {
    var x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  /**
   * 沿枝条铺叶子。
   *
   * 1. 按枝条长度把 total 片叶子分配到各条枝上（长枝多分几片）
   * 2. 每条枝从“枝梢”往“枝根”排，叶子垂直于枝条左右错开
   * 3. 加一点确定性抖动，避免排得像糖葫芦
   *
   * 这样任意人数都能自动排开，不会互相压住。
   */
  function layoutAlongBranches(config) {
    var count = config.total;
    var spread = config.spread;

    var segs = config.branches.map(function (br) {
      var dx = br.b[0] - br.a[0];
      var dy = br.b[1] - br.a[1];
      return { a: br.a, b: br.b, dx: dx, dy: dy, len: Math.hypot(dx, dy) || 1 };
    });

    var totalLen = segs.reduce(function (sum, seg) {
      return sum + seg.len;
    }, 0);

    // 1. 按枝长分配叶子数，每条枝至少一片
    var alloc = segs.map(function (seg) {
      return Math.max(1, Math.round((seg.len / totalLen) * count));
    });

    var allocated = alloc.reduce(function (a, b) { return a + b; }, 0);
    while (allocated > count) {
      var maxI = alloc.indexOf(Math.max.apply(null, alloc));
      if (alloc[maxI] <= 1) break;
      alloc[maxI]--;
      allocated--;
    }
    while (allocated < count) {
      var maxJ = alloc.indexOf(Math.max.apply(null, alloc));
      alloc[maxJ]++;
      allocated++;
    }

    var points = [];
    var index = 0;
    var maxPerBranch = Math.max.apply(null, alloc);

    // 2. 轮转取点：每一轮各条枝各出一片
    for (var round = 0; round < maxPerBranch; round++) {
      for (var s = 0; s < segs.length; s++) {
        if (round >= alloc[s]) continue;

        var seg = segs[s];

        // t：1 = 枝梢，0 = 枝根。先排枝梢，因为那里最显眼
        var t = 1 - (round + 0.5) / alloc[s];

        var x = seg.a[0] + seg.dx * t;
        var y = seg.a[1] + seg.dy * t;

        // 垂直于枝条的偏移：叶子分列枝条两侧
        var offset = (noise(index * 2.7 + s) - 0.5) * 2 * spread;
        x += (-seg.dy / seg.len) * offset;
        y += (seg.dx / seg.len) * offset;

        // 沿枝方向再抖一点，避免整齐得像排队
        var jitter = (noise(index * 5.1 + 2) - 0.5) * 0.9;
        x += (seg.dx / seg.len) * jitter;
        y += (seg.dy / seg.len) * jitter;

        points.push({
          x: x,
          y: y,
          scale: 0.78 + 0.22 * t,
          delay: (index / Math.max(1, count)) * 1.1,
          i: index
        });

        index++;
      }
    }

    return points.slice(0, count);
  }

  /* 卡片水平微调：靠近舞台左右边缘的叶子，把叶卡往里推，避免出界 */
  function shiftFor(x) {
    var halfCard = 15;
    if (x < halfCard) return ((halfCard - x) * 12).toFixed(0) + "px";
    if (x > 100 - halfCard) return (-((x - (100 - halfCard)) * 12)).toFixed(0) + "px";
    return "0px";
  }

  /* 把算好的坐标写进叶子的 CSS 变量 */
  function applyPoint(el, point, baseSize, sizeFactor) {
    el.style.setProperty("--x", point.x.toFixed(2) + "%");
    el.style.setProperty("--y", point.y.toFixed(2) + "%");
    el.style.setProperty("--size", Math.round(baseSize * point.scale * sizeFactor) + "px");
    el.style.setProperty("--shift", shiftFor(point.x));
    el.style.setProperty("--delay", point.delay.toFixed(2) + "s");

    if (point.y < 29) {
      el.setAttribute("data-card", "below");
    } else {
      el.removeAttribute("data-card");
    }
  }

  /* 生成一片“未收录成员”的淡叶：只贡献密度，不可点击 */
  function createGhostLeaf(point, baseSize) {
    var leaf = document.createElement("span");
    leaf.className = "leaf leaf--ghost leaf--" + TONES[point.i % TONES.length];
    leaf.setAttribute("aria-hidden", "true");

    leaf.style.setProperty("--x", point.x.toFixed(2) + "%");
    leaf.style.setProperty("--y", point.y.toFixed(2) + "%");
    leaf.style.setProperty("--size", Math.round(baseSize * point.scale * 0.72) + "px");
    leaf.style.setProperty("--delay", "0s");

    leaf.innerHTML =
      '<svg class="leaf__shape" viewBox="0 0 100 100">' +
      '<path class="leaf__blade" d="' + LEAF_PATH + '"/>' +
      "</svg>";

    return leaf;
  }

  /**
   * 对整棵树做一次布局：
   * 1. 清掉 HTML 里手写的装饰叶（它们只是降级内容）
   * 2. 读出所有带 data-cohort 的成员叶，按届分组
   * 3. 每届按真实人数沿枝条铺叶，已收录的成员优先占枝梢位置
   */
  function layoutTree() {
    var stage = document.querySelector(".tree-stage");
    if (!stage) return;

    Array.prototype.slice
      .call(stage.querySelectorAll(".leaf--mini"))
      .forEach(function (el) { el.remove(); });

    var members = Array.prototype.slice.call(stage.querySelectorAll(".leaf[data-cohort]"));
    var groups = {};
    members.forEach(function (el) {
      var year = el.getAttribute("data-cohort");
      (groups[year] = groups[year] || []).push(el);
    });

    var fallingLayer = stage.querySelector(".falling-layer");

    Object.keys(cohortBranches).forEach(function (year) {
      var conf = cohortBranches[year];
      var mine = groups[year] || [];

      var points = layoutAlongBranches(conf);

      // 已收录成员：优先占枝梢的点，尺寸略微放大
      mine.forEach(function (el, index) {
        var point = points[index] || points[points.length - 1];
        applyPoint(el, point, conf.sizeBase, 1.12);
      });

      // 其余成员：淡叶，表示“这届还有这么多人”
      for (var i = mine.length; i < conf.total; i++) {
        var ghost = createGhostLeaf(points[i], conf.sizeBase);
        if (fallingLayer) {
          stage.insertBefore(ghost, fallingLayer);
        } else {
          stage.appendChild(ghost);
        }
      }
    });
  }


  /* =======================================================================
     B. 通用小工具
     ======================================================================= */

  /* 数据里可能出现任何字符，拼 HTML 前统一转义 */
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function textOf(root, selector) {
    var el = root.querySelector(selector);
    return el ? el.textContent.trim() : "";
  }


  /* =======================================================================
     C. 页面交互
     ======================================================================= */

  var header = document.querySelector(".site-header");

  function updateHeader() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 12);
  }

  updateHeader();
  window.addEventListener("scroll", updateHeader, { passive: true });

  var leaves = [];

  function closeAllLeaves(except) {
    leaves.forEach(function (leaf) {
      if (leaf === except) return;
      leaf.classList.remove("is-open");
      leaf.setAttribute("aria-expanded", "false");
    });
  }

  function bindLeaves() {
    // 每次重建叶子后都要重新查询
    leaves = Array.prototype.slice.call(document.querySelectorAll(".leaf"));

    leaves.forEach(function (leaf) {
      if (leaf.tagName !== "BUTTON") return;
      // 避免重复绑定
      if (leaf.dataset.leafBound === "1") return;
      leaf.dataset.leafBound = "1";

      leaf.setAttribute("aria-expanded", "false");

      leaf.addEventListener("click", function (event) {
        var willOpen = !leaf.classList.contains("is-open");
        closeAllLeaves(leaf);
        leaf.classList.toggle("is-open", willOpen);
        leaf.setAttribute("aria-expanded", String(willOpen));
        event.stopPropagation();
      });
    });
  }

  document.addEventListener("click", function (event) {
    if (event.target.closest(".leaf")) return;
    closeAllLeaves(null);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeAllLeaves(null);
  });

  window.addEventListener("hashchange", function () {
    closeAllLeaves(null);
  });


  /* =======================================================================
     D. 届别弹层
     ======================================================================= */

  var dialog = null;
  var dialogGrid = null;
  var dialogTitle = null;
  var dialogDesc = null;
  var dialogTotal = null;
  var dialogCount = null;
  var dialogScroller = null;
  var lastFocused = null;

  /**
   * 从主页叶卡读取已收录成员。
   * 每次打开弹层都重新读，这样数据重建后内容自动同步。
   */
  function collectMembers() {
    var groups = {};

    Array.prototype.forEach.call(
      document.querySelectorAll(".leaf[data-cohort]"),
      function (leaf) {
        var year = leaf.getAttribute("data-cohort");
        var card = leaf.querySelector(".leaf__card");
        if (!card) return;

        (groups[year] = groups[year] || []).push({
          initial: textOf(card, ".leaf-card__avatar"),
          name: textOf(card, ".leaf-card__name"),
          meta: textOf(card, ".leaf-card__meta"),
          quote: textOf(card, ".leaf-card__quote"),
          book: textOf(card, ".leaf-card__book").replace(/^推荐/, "").trim()
        });
      }
    );

    return groups;
  }

  function readDesc(year) {
    var card = document.querySelector('.cohort-card[data-cohort-open="' + year + '"]');
    return card ? textOf(card, ".cohort-card__desc") : "";
  }

  function buildMemberCard(member) {
    var card = document.createElement("article");
    card.className = "member-card";

    card.innerHTML =
      '<div class="member-card__head">' +
        '<span class="member-card__avatar">' +
          escapeHtml(member.initial || member.name.charAt(0)) +
        "</span>" +
        "<div>" +
          '<h3 class="member-card__name">' + escapeHtml(member.name) + "</h3>" +
          '<p class="member-card__meta">' + escapeHtml(member.meta) + "</p>" +
        "</div>" +
      "</div>" +
      '<p class="member-card__quote">' + escapeHtml(member.quote) + "</p>" +
      (member.book
        ? '<p class="member-card__book">' +
            '<i class="fa-solid fa-book-open" aria-hidden="true"></i>' +
            escapeHtml(member.book) +
          "</p>"
        : "");

    return card;
  }

  function buildPendingCard(year, index) {
    var card = document.createElement("article");
    card.className = "member-card member-card--pending";

    card.innerHTML =
      '<div class="member-card__head">' +
        '<span class="member-card__avatar">' +
          '<i class="fa-solid fa-leaf" aria-hidden="true"></i>' +
        "</span>" +
        "<div>" +
          '<h3 class="member-card__name">待收录</h3>' +
          '<p class="member-card__meta">' + escapeHtml(year) + " 届 · 第 " + pad2(index) + " 片叶子</p>" +
        "</div>" +
      "</div>" +
      '<p class="member-card__quote">这一片叶子还在等它的主人来写下名字。</p>';

    return card;
  }

  function renderCohort(year) {
    if (!dialog || !dialogGrid) return;

    var conf = cohortBranches[year];
    if (!conf) return;

    var byYear = collectMembers();
    var recorded = byYear[year] || [];
    var pending = Math.max(0, conf.total - recorded.length);

    dialogTitle.textContent = year + " 届";
    dialogDesc.textContent = readDesc(year);
    dialogTotal.textContent = String(conf.total);
    dialogCount.textContent = String(recorded.length);

    dialogGrid.innerHTML = "";
    recorded.forEach(function (member) {
      dialogGrid.appendChild(buildMemberCard(member));
    });
    for (var i = 0; i < pending; i++) {
      dialogGrid.appendChild(buildPendingCard(year, recorded.length + i + 1));
    }
  }

  function openCohort(year, trigger) {
    if (!dialog || typeof dialog.showModal !== "function") return;

    renderCohort(year);
    lastFocused = trigger || document.activeElement;
    dialog.showModal();
    document.documentElement.classList.add("is-dialog-open");

    // 打开后再复位滚动：dialog 未显示时设置 scrollTop 不生效
    if (dialogScroller) dialogScroller.scrollTop = 0;

    var closeBtn = dialog.querySelector("[data-dialog-close]");
    if (closeBtn) closeBtn.focus();
  }

  function closeCohort() {
    if (dialog && dialog.open) dialog.close();
  }

  /* 绑定所有入口：树枝标签 + 届别卡。数据重建后可以重复调用 */
  function bindCohortTriggers() {
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-cohort-open]"),
      function (trigger) {
        if (trigger.dataset.cohortBound === "1") return;
        trigger.dataset.cohortBound = "1";

        trigger.addEventListener("click", function (event) {
          event.preventDefault();
          openCohort(trigger.getAttribute("data-cohort-open"), trigger);
        });
      }
    );
  }

  function initCohortDialog() {
    dialog = document.getElementById("cohortDialog");
    if (!dialog || typeof dialog.showModal !== "function") return;

    dialogGrid = dialog.querySelector("[data-dialog-grid]");
    dialogTitle = dialog.querySelector("#cohortDialogTitle");
    dialogDesc = dialog.querySelector("[data-dialog-desc]");
    dialogTotal = dialog.querySelector("[data-dialog-total]");
    dialogCount = dialog.querySelector("[data-dialog-count]");
    dialogScroller = dialog.querySelector(".cohort-dialog__scroll");

    Array.prototype.forEach.call(
      dialog.querySelectorAll("[data-dialog-close]"),
      function (btn) { btn.addEventListener("click", closeCohort); }
    );

    // 点击遮罩关闭：只有点到 dialog 本身，而不是面板内部
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) closeCohort();
    });

    // Esc 关闭也会触发 close，统一在这里恢复滚动与焦点
    dialog.addEventListener("close", function () {
      document.documentElement.classList.remove("is-dialog-open");
      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    });

    bindCohortTriggers();
  }


  /* =======================================================================
     E. 数据驱动渲染
     -----------------------------------------------------------------------
     cohorts 的结构见 data/index/cohorts.json：
     { year, label, total, desc, sizeBase, spread, featured, tag, branches, members }
     ======================================================================= */

  /* 用数据生成一片成员叶（含叶卡），结构和 HTML 里的静态叶子一致 */
  function createMemberLeaf(cohort, member) {
    var leaf = document.createElement("button");
    leaf.type = "button";
    leaf.className = "leaf leaf--" + (member.tone || "red");
    leaf.setAttribute("data-cohort", String(cohort.year));
    leaf.setAttribute(
      "aria-label",
      member.name + "，" + cohort.year + " 届" + (member.role || "")
    );

    var meta = cohort.year + " 届 · " + (member.role || "成员");

    leaf.innerHTML =
      '<span class="leaf__sway">' +
        '<svg class="leaf__shape" viewBox="0 0 100 100" aria-hidden="true">' +
          '<path class="leaf__blade" d="' + LEAF_PATH + '"/>' +
          '<path class="leaf__veins" d="' + VEIN_PATH + '"/>' +
        "</svg>" +
      "</span>" +
      '<span class="leaf__card">' +
        '<span class="leaf-card__head">' +
          '<span class="leaf-card__avatar">' + escapeHtml(member.name.charAt(0)) + "</span>" +
          '<span class="leaf-card__id">' +
            '<span class="leaf-card__name">' + escapeHtml(member.name) + "</span>" +
            '<span class="leaf-card__meta">' + escapeHtml(meta) + "</span>" +
          "</span>" +
        "</span>" +
        '<span class="leaf-card__quote">“' + escapeHtml(member.quote) + '”</span>' +
        (member.book
          ? '<span class="leaf-card__book">' +
              '<i class="fa-solid fa-book-open" aria-hidden="true"></i>推荐' +
              escapeHtml(member.book) +
            "</span>"
          : "") +
      "</span>";

    return leaf;
  }

  /* 用数据生成枝上的届别标签 */
  function createBranchTag(cohort) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "branch-tag branch-tag--" + cohort.year;
    btn.setAttribute("data-cohort-open", String(cohort.year));
    btn.setAttribute("aria-label", "查看 " + cohort.year + " 届成员");

    var tag = cohort.tag || {};
    if (tag.left) btn.style.left = tag.left;
    if (tag.right) btn.style.right = tag.right;
    if (tag.top) btn.style.top = tag.top;
    if (tag.align === "right") btn.classList.add("branch-tag--right");

    btn.innerHTML =
      '<span class="branch-tag__line" aria-hidden="true"></span>' +
      '<span class="branch-tag__year">' + escapeHtml(cohort.year) + "</span>" +
      '<span class="branch-tag__label">' + escapeHtml(cohort.label) + "</span>";

    return btn;
  }

  /* 用数据生成届别卡 */
  function createCohortCard(cohort) {
    var card = document.createElement("a");
    card.className = "cohort-card" + (cohort.featured ? " cohort-card--featured" : "");
    card.href = "#cohorts";
    card.setAttribute("data-cohort-open", String(cohort.year));
    card.setAttribute("aria-label", "进入 " + cohort.year + " 届");

    card.innerHTML =
      '<span class="cohort-card__top">' +
        '<span class="cohort-card__year">' + escapeHtml(cohort.year) + "</span>" +
        '<span class="cohort-card__badge">' + escapeHtml(cohort.label) + "</span>" +
      "</span>" +
      '<span class="cohort-card__desc">' + escapeHtml(cohort.desc) + "</span>" +
      '<span class="cohort-card__foot">' +
        '<span class="cohort-card__stat">' +
          '<i class="fa-solid fa-leaf" aria-hidden="true"></i> ' +
          escapeHtml(cohort.total) + " 位成员" +
        "</span>" +
        '<span class="cohort-card__arrow">' +
          '<i class="fa-solid fa-arrow-right" aria-hidden="true"></i>' +
        "</span>" +
      "</span>";

    return card;
  }

  /**
   * 用数据重建整棵树：
   * 1. 清掉 HTML 里的静态降级内容
   * 2. 重建枝标签、成员叶、届别卡
   * 3. 更新布局配置并重新铺叶子
   * 4. 重新绑定交互（新生成的元素需要新的监听）
   */
  function renderFromData(cohorts) {
    var stage = document.querySelector(".tree-stage");
    var grid = document.querySelector(".cohort-grid");
    if (!stage || !grid) return;

    var fallingLayer = stage.querySelector(".falling-layer");

    // 1. 清空降级内容
    Array.prototype.forEach.call(
      stage.querySelectorAll(".leaf, .branch-tag"),
      function (el) { el.remove(); }
    );
    grid.innerHTML = "";

    // 2. 重建
    cohortBranches = {};

    cohorts.forEach(function (cohort) {
      cohortBranches[cohort.year] = {
        total: cohort.total,
        sizeBase: cohort.sizeBase,
        spread: cohort.spread,
        branches: cohort.branches
      };

      var tag = createBranchTag(cohort);
      if (fallingLayer) {
        stage.insertBefore(tag, fallingLayer);
      } else {
        stage.appendChild(tag);
      }

      (cohort.members || []).forEach(function (member) {
        var leaf = createMemberLeaf(cohort, member);
        if (fallingLayer) {
          stage.insertBefore(leaf, fallingLayer);
        } else {
          stage.appendChild(leaf);
        }
      });

      grid.appendChild(createCohortCard(cohort));
    });

    // 3. 重新布局
    layoutTree();

    // 4. 重新绑定
    bindLeaves();
    bindCohortTriggers();

    // 弹层内容基于旧数据，关掉避免看到过期信息
    if (dialog && dialog.open) closeCohort();
  }

  /* 加载数据；失败就保持页面里的静态内容 */
  function loadCohortData() {
    if (!window.FORM_DATA || typeof window.FORM_DATA.load !== "function") return;

    window.FORM_DATA.load()
      .then(function (data) {
        if (!data || !Array.isArray(data.cohorts) || !data.cohorts.length) return;
        renderFromData(data.cohorts);
      })
      .catch(function (err) {
        // file:// 预览、离线、或 JSON 写错时会走到这里，不影响静态内容
        if (window.console && console.info) {
          console.info("[锋木] 未加载外部数据，使用页面内静态内容：", err.message);
        }
      });
  }


  /* =======================================================================
     F. 启动
     -----------------------------------------------------------------------
     先用页面里的静态内容铺一次（file:// 下这就是最终效果），
     数据加载成功后再整体重建。
     ======================================================================= */
  layoutTree();
  bindLeaves();
  initCohortDialog();
  loadCohortData();
})();
