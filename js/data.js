/* =========================================================================
   锋木读书会 · 电子社团谱
   data.js — 数据加载层
   -------------------------------------------------------------------------
   职责只有一件事：把 data/ 下的 JSON 读出来，整理成一个数组。

   目录约定（与任务书一致）：
     data/index/cohorts.json   届别索引：有哪些届、每届多少人、成员分片在哪
     data/people/2019-a.json   人员分片：每届一个文件，一片最多 50-100 人

   为什么单独一层：
     · main.js 只关心“拿到数据以后怎么画”，不关心从哪里读
     · 以后要换数据源（比如接 GitHub API 或自建后端），只改这个文件

   ⚠️ file:// 直接双击打开时，浏览器会拦截 fetch（CORS），
      这时 load() 会 reject，main.js 会自动退回页面里的静态内容。
      想在本地看到数据驱动效果，请在项目目录起一个静态服务器，例如：
        npx serve .
      然后访问 http://localhost:3000
   ========================================================================= */

(function (global) {
  "use strict";

  var INDEX_URL = "data/index/cohorts.json";

  function fetchJson(url) {
    return fetch(url, { cache: "no-cache" }).then(function (res) {
      if (!res.ok) {
        throw new Error(url + " 加载失败（HTTP " + res.status + "）");
      }
      return res.json();
    });
  }

  /**
   * 先读届别索引，再并行读各届的人员分片。
   * 返回结构：
   * [
   *   { year, label, total, desc, sizeBase, spread, featured, tag, branches,
   *     members: [ { name, role, quote, book, tone } ] }
   * ]
   */
  function loadAll() {
    return fetchJson(INDEX_URL).then(function (index) {
      if (!index || !Array.isArray(index.cohorts)) {
        throw new Error("cohorts.json 结构不正确：缺少 cohorts 数组");
      }

      return Promise.all(
        index.cohorts.map(function (cohort) {
          if (!cohort.people) {
            throw new Error(cohort.year + " 届缺少 people 分片路径");
          }

          return fetchJson(cohort.people).then(function (file) {
            var members = Array.isArray(file.members) ? file.members : [];
            var merged = {};

            // 合并届别配置与成员列表，main.js 只面对一个扁平结构
            Object.keys(cohort).forEach(function (key) {
              merged[key] = cohort[key];
            });
            merged.members = members;

            return merged;
          });
        })
      ).then(function (cohorts) {
        // 按年份排序，新增届别时不用手动调整顺序
        cohorts.sort(function (a, b) {
          return Number(a.year) - Number(b.year);
        });

        return { cohorts: cohorts };
      });
    });
  }

  global.FORM_DATA = {
    load: function () {
      if (location.protocol === "file:") {
        return Promise.reject(
          new Error("file:// 预览模式，跳过外部数据加载")
        );
      }
      return loadAll();
    }
  };
})(window);
