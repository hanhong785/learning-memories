/* ==========================================================================
   Skills 硬技能体系（2026）— 前端交互
   纯原生 JavaScript，无第三方依赖。
   ========================================================================== */
(function () {
  'use strict';

  var DATA = Array.isArray(window.SKILL_DOMAINS) ? window.SKILL_DOMAINS : [];
  var MARKS = { computer: 'CS', mechanical: 'ME' };
  var STATUS_KEY = 'skills-status-v1';
  var LEGACY_MASTERY_KEY = 'skills-mastery-v1';
  var CHECKIN_KEY = 'skills-checkin-v1';
  var THEME_KEY = 'skills-theme';
  var PUSH_LEARNED_KEY = 'skills-push-learned-v1';
  var PUSH_HISTORY_KEY = 'skills-push-history-v1';
  var PUSH_HISTORY_LIMIT = 500;
  var NOTE_DB_NAME = 'skills-diary-db';
  var NOTE_MAX_FILE_SIZE = 50 * 1024 * 1024;
  var PLAN_KEY = 'skills-daily-plans-v1';
  var DIARY_LAYOUT_KEY = 'skills-diary-layout-v1';
  var NX_SPLIT_MIGRATION_KEY = 'skills-nx-split-v1';
  var STATUS_LABELS = { todo: '未学习', learning: '在学中', done: '已学完' };
  var STATUS_ORDER = ['todo', 'learning', 'done'];
  var MAX_TITLE_RESULTS = 60;
  var MAX_ITEM_RESULTS = 300;
  var HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  var ICON = {
    search: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M20 20l-3.6-3.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    target: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    check: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 12.4l2.7 2.7L16 9.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    close: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    copy: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    calendar: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 3v4M16 3v4M3 10h18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M8.5 15l2.2 2.2 4.3-4.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    notebook: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h11a2 2 0 012 2v13a1 1 0 01-1 1H7a3 3 0 01-3-3V6a2 2 0 012-2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M4 8h3M4 12h3M4 16h3M10 9h6M10 13h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    paperclip: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5l-8.5 8.5a5 5 0 01-7.1-7.1l9-9a3.5 3.5 0 015 5l-9 9a2 2 0 01-2.8-2.8l8-8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    external: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 4l-9 9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M18 14v4a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  var domainsById = new Map();
  var itemIndex = new Map();
  var titleEntries = [];
  var sectionCounts = new Map();
  var sectionKeys = new Map();
  var domainStats = new Map();
  var domainKeys = new Map();
  var totalUniqueKeys = new Set();

  var ui = {
    sidebar: document.getElementById('sidebar'),
    sidebarNav: document.getElementById('sidebarNav'),
    sidebarScrim: document.getElementById('sidebarScrim'),
    menuToggle: document.getElementById('menuToggle'),
    main: document.getElementById('main'),
    searchInput: document.getElementById('searchInput'),
    searchClear: document.getElementById('searchClear'),
    searchKbd: document.getElementById('searchKbd'),
    checkinBtn: document.getElementById('checkinBtn'),
    checkinLabel: document.getElementById('checkinLabel'),
    checkinModal: document.getElementById('checkinModal'),
    checkinPanel: document.getElementById('checkinPanel'),
    noteModal: document.getElementById('noteModal'),
    noteModalPanel: document.getElementById('noteModalPanel'),
    planModal: document.getElementById('planModal'),
    planPanel: document.getElementById('planPanel'),
    themeToggle: document.getElementById('themeToggle'),
    drawer: document.getElementById('drawer'),
    drawerInner: document.getElementById('drawerInner'),
    drawerBackdrop: document.getElementById('drawerBackdrop'),
    backupInput: document.getElementById('backupFileInput'),
    toast: document.getElementById('toast')
  };

  var state = {
    route: { name: 'overview' },
    searchScope: 'all',
    lastNonSearchHash: '#/',
    lastFocused: null,
    drawerKey: null,
    toastTimer: null,
    diaryFilters: { date: '', module: 'all', group: '' },
    noteLastFocused: null,
    planLastFocused: null,
    planDate: dateKey(new Date()),
    planEditingId: null
  };

  var searchTimer = null;
  var routeFrame = null;
  var composing = false;
  var backupBusy = false;

  var statuses = loadStatuses();
  var pushLearned = loadPushLearned();
  var pushHistory = loadPushHistory();
  var pushCache = new Map();
  var sectionItemCache = new Map();
  var pushState = null;
  var pushRequestSeq = 0;
  var pushServerUnavailable = false;
  var pushJsonpSeq = 0;
  var PUSH_RSS2JSON_ENDPOINT = 'https://api.rss2json.com/v1/api.json?rss_url=';
  var PUSH_ALLORIGINS_ENDPOINT = 'https://api.allorigins.win/raw?url=';
  var PUSH_BAIKE_ENDPOINT = 'https://baike.baidu.com/api/openapi/BaikeLemmaCardApi?scope=103&format=json&appid=379020&bk_length=600&bk_key=';
  var PUSH_BLOCKED_HOSTS = [
    'bing.com', 'microsoft.com', 'youtube.com', 'youtu.be', 'bilibili.com', 'b23.tv',
    'v.qq.com', 'youku.com', 'iqiyi.com', 'ixigua.com', 'douyin.com', 'tiktok.com'
  ];
  var checkins = loadCheckins();
  var dailyPlans = loadDailyPlans();
  var diaryLayout = loadDiaryLayout();
  var midnightPlanTimer = null;
  var lastPlanDayKey = dateKey(new Date());
  var diaryNotes = [];
  var diaryLoaded = false;
  var diaryLoadError = null;
  var diaryLoadPromise = null;
  var diaryDbPromise = null;
  var noteEditingId = null;
  var notePendingFiles = [];
  var noteRemovedFileIds = new Set();

  /* ---------- 基础工具 ---------- */

  function normalizeKey(value) {
    return String(value).trim().replace(/\s+/g, ' ').toLowerCase();
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return HTML_ESCAPES[ch];
    });
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function shortTitle(domain) {
    return String(domain.title).replace(/（2026）\s*$/, '');
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value);
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function decodePart(value) {
    try {
      return decodeURIComponent(value);
    } catch (error) {
      return value;
    }
  }

  function setPageTitle(title) {
    document.title = title;
  }

  function notifyLearningDataChanged(key) {
    try {
      window.dispatchEvent(new CustomEvent('skills-data-changed', { detail: { key: key || '' } }));
    } catch (error) {
      /* 兼容不支持 CustomEvent 的旧浏览器 */
    }
  }

  function domainMark(domain) {
    return MARKS[domain.id] || 'SK';
  }

  function sectionScopeKey(domainId, sectionId) {
    return domainId + '::section::' + sectionId;
  }

  function getStatus(key) {
    return statuses.get(key) || 'todo';
  }

  /* ---------- 索引 ---------- */

  function addItem(item, occurrence, keys) {
    var key = normalizeKey(item);
    var record = itemIndex.get(key);
    if (!record) {
      record = { key: key, name: item, searchText: String(item).toLowerCase(), occurrences: [] };
      itemIndex.set(key, record);
    }
    record.occurrences.push(occurrence);
    if (keys) keys.add(key);
    totalUniqueKeys.add(key);
    return key;
  }

  function computeDomainStats(domain, keys) {
    var groups = 0;
    var moduleItems = 0;
    var tableItems = 0;
    domain.sections.forEach(function (section) {
      section.groups.forEach(function (group) {
        groups += 1;
        group.blocks.forEach(function (block) {
          moduleItems += block.items.length;
        });
      });
    });
    domain.tables.forEach(function (table) {
      table.rows.forEach(function (row) {
        tableItems += row.items.length;
      });
    });
    return {
      modules: domain.sections.length,
      groups: groups,
      tables: domain.tables.length,
      moduleItems: moduleItems,
      tableItems: tableItems,
      uniqueItems: keys.size
    };
  }

  function buildIndex() {
    DATA.forEach(function (domain) {
      domainsById.set(domain.id, domain);
      var keys = new Set();
      domainKeys.set(domain.id, keys);
      var counts = new Map();

      domain.sections.forEach(function (section) {
        var sectionKeySet = new Set();
        titleEntries.push({ type: 'section', name: section.title, searchText: section.title.toLowerCase(), domain: domain, section: section });

        section.groups.forEach(function (group) {
          titleEntries.push({ type: 'group', name: group.title, searchText: group.title.toLowerCase(), domain: domain, section: section, group: group });

          group.blocks.forEach(function (block) {
            block.items.forEach(function (item) {
              var itemKey = addItem(item, {
                kind: 'module',
                item: item,
                domain: domain,
                section: section,
                group: group,
                block: block,
                href: '#/' + domain.id + '/section/' + section.id + '?group=' + encodeURIComponent(group.id) + '&item=' + encodeURIComponent(item)
              }, keys);
              sectionKeySet.add(itemKey);
            });
          });
        });

        counts.set(section.id, sectionKeySet.size);
        sectionKeys.set(sectionScopeKey(domain.id, section.id), sectionKeySet);
      });

      sectionCounts.set(domain.id, counts);

      domain.tables.forEach(function (table) {
        var tableName = table.id + ' ' + table.title;
        titleEntries.push({ type: 'table', name: tableName, searchText: tableName.toLowerCase(), domain: domain, table: table });
        table.rows.forEach(function (row) {
          row.items.forEach(function (item) {
            addItem(item, {
              kind: 'table',
              item: item,
              domain: domain,
              table: table,
              row: row,
              href: '#/' + domain.id + '/tables/' + table.id + '?item=' + encodeURIComponent(item)
            }, keys);
          });
        });
      });

      domainStats.set(domain.id, computeDomainStats(domain, keys));
    });
  }

  /* ---------- 学习状态与进度 ---------- */

  function loadStatuses() {
    var map = new Map();
    try {
      var raw = localStorage.getItem(STATUS_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          Object.keys(data).forEach(function (key) {
            if (data[key] === 'learning' || data[key] === 'done') map.set(key, data[key]);
          });
        }
        return map;
      }
      var legacy = JSON.parse(localStorage.getItem(LEGACY_MASTERY_KEY) || '[]');
      if (Array.isArray(legacy)) {
        legacy.forEach(function (key) {
          if (typeof key === 'string') map.set(key, 'done');
        });
      }
    } catch (error) {
      /* ignore */
    }
    return map;
  }

  function saveStatuses() {
    var data = {};
    statuses.forEach(function (value, key) {
      data[key] = value;
    });
    try {
      localStorage.setItem(STATUS_KEY, JSON.stringify(data));
    } catch (error) {
      /* 隐私模式或存储不可用时忽略 */
    }
    notifyLearningDataChanged(STATUS_KEY);
  }

  function migrateLegacyNxStatus() {
    try {
      if (localStorage.getItem(NX_SPLIT_MIGRATION_KEY)) return;
      var legacy = statuses.get('nx');
      if (legacy && !statuses.has('nx（ug）')) {
        statuses.set('nx（ug）', legacy);
        saveStatuses();
      }
      localStorage.setItem(NX_SPLIT_MIGRATION_KEY, '1');
    } catch (error) {
      /* ignore */
    }
  }

  function keysForScope(scope) {
    if (!scope || scope === 'all') return totalUniqueKeys;
    if (scope.indexOf('::section::') !== -1) return sectionKeys.get(scope) || new Set();
    return domainKeys.get(scope) || new Set();
  }

  function progressStats(scope) {
    var keys = keysForScope(scope);
    var counts = { todo: 0, learning: 0, done: 0 };
    keys.forEach(function (key) {
      var status = statuses.get(key) || 'todo';
      if (!counts.hasOwnProperty(status)) status = 'todo';
      counts[status] += 1;
    });
    var total = keys.size;
    return {
      todo: counts.todo,
      learning: counts.learning,
      done: counts.done,
      total: total,
      pct: total ? {
        todo: (counts.todo / total) * 100,
        learning: (counts.learning / total) * 100,
        done: (counts.done / total) * 100
      } : { todo: 0, learning: 0, done: 0 }
    };
  }

  function formatPercent(pct, count, total) {
    if (!count) return '0%';
    if (count === total) return '100%';
    if (pct < 0.1) return '<0.1%';
    if (pct < 10 || (pct > 99 && pct < 100)) {
      var oneDecimal = pct.toFixed(1);
      if (oneDecimal.endsWith('.0')) oneDecimal = oneDecimal.slice(0, -2);
      return oneDecimal + '%';
    }
    return Math.round(pct) + '%';
  }

  function progressAriaLabel(stats) {
    return '未学习 ' + formatPercent(stats.pct.todo, stats.todo, stats.total) +
      '，在学中 ' + formatPercent(stats.pct.learning, stats.learning, stats.total) +
      '，已学完 ' + formatPercent(stats.pct.done, stats.done, stats.total);
  }

  function legendItem(status, stats) {
    return '<span class="tri-legend-item">' +
      '<i class="tri-legend-dot tri-dot-' + status + '"></i>' +
      '<span>' + STATUS_LABELS[status] + '</span>' +
      '<b class="tri-legend-pct" data-pct="' + status + '">' + formatPercent(stats.pct[status], stats[status], stats.total) + '</b>' +
      '<span class="tri-legend-count" data-count="' + status + '">(' + stats[status] + ')</span>' +
    '</span>';
  }

  function progressMarkup(scope, variant) {
    var stats = progressStats(scope);
    var mode = variant || 'full';
    var cls = 'progress tri-progress' + (mode === 'compact' ? ' is-compact' : '') + (mode === 'mini' ? ' is-mini' : '');
    var head = mode === 'mini' ? '' :
      '<div class="progress-head"><span>学习进度</span><span class="progress-num" data-progress-total>共 ' + stats.total.toLocaleString('zh-CN') + ' 项</span></div>';

    return '<div class="' + cls + '" data-progress="' + escapeAttr(scope) + '">' +
      head +
      '<div class="tri-track" role="img" aria-label="' + progressAriaLabel(stats) + '">' +
        '<span class="tri-seg tri-seg-todo" data-seg="todo" style="width:' + stats.pct.todo.toFixed(2) + '%"></span>' +
        '<span class="tri-seg tri-seg-learning" data-seg="learning" style="width:' + stats.pct.learning.toFixed(2) + '%"></span>' +
        '<span class="tri-seg tri-seg-done" data-seg="done" style="width:' + stats.pct.done.toFixed(2) + '%"></span>' +
      '</div>' +
      '<div class="tri-legend">' + legendItem('todo', stats) + legendItem('learning', stats) + legendItem('done', stats) + '</div>' +
    '</div>';
  }

  function updateProgressUI() {
    document.querySelectorAll('[data-progress]').forEach(function (element) {
      var stats = progressStats(element.getAttribute('data-progress'));
      STATUS_ORDER.forEach(function (status) {
        var segment = element.querySelector('[data-seg="' + status + '"]');
        if (segment) segment.style.width = stats.pct[status].toFixed(2) + '%';
        var pct = element.querySelector('[data-pct="' + status + '"]');
        if (pct) pct.textContent = formatPercent(stats.pct[status], stats[status], stats.total);
        var count = element.querySelector('[data-count="' + status + '"]');
        if (count) count.textContent = '(' + stats[status] + ')';
      });
      var total = element.querySelector('[data-progress-total]');
      if (total) total.textContent = '共 ' + stats.total.toLocaleString('zh-CN') + ' 项';
      var track = element.querySelector('.tri-track');
      if (track) track.setAttribute('aria-label', progressAriaLabel(stats));
    });
    updateStatusCountsUI();
  }

  function updateStatusCountsUI() {
    var stats = progressStats('all');
    document.querySelectorAll('[data-status-count="learning"]').forEach(function (element) {
      element.textContent = stats.learning.toLocaleString('zh-CN');
    });
    document.querySelectorAll('[data-status-count="done"]').forEach(function (element) {
      element.textContent = stats.done.toLocaleString('zh-CN');
    });
  }

  function refreshStatusUI(key) {
    var status = getStatus(key);

    document.querySelectorAll('.chip[data-item]').forEach(function (chip) {
      if (normalizeKey(chip.getAttribute('data-item')) !== key) return;
      var item = chip.getAttribute('data-item');
      chip.classList.toggle('is-learning', status === 'learning');
      chip.classList.toggle('is-done', status === 'done');
      chip.setAttribute('data-status', status);
      chip.setAttribute('aria-label', item + (status === 'todo' ? '' : '，' + STATUS_LABELS[status]) + '，查看详情');
      chip.setAttribute('title', STATUS_LABELS[status] + ' · 查看详情');
    });

    document.querySelectorAll('[data-open-item]').forEach(function (row) {
      if (normalizeKey(row.getAttribute('data-open-item')) !== key) return;
      row.classList.toggle('is-learning', status === 'learning');
      row.classList.toggle('is-done', status === 'done');
      row.setAttribute('data-status', status);
      var pill = row.querySelector('[data-result-status]');
      if (pill) {
        pill.className = 'status-pill status-' + status;
        pill.textContent = STATUS_LABELS[status];
      }
    });

    if (state.drawerKey === key) {
      ui.drawerInner.querySelectorAll('[data-set-status]').forEach(function (button) {
        var active = button.getAttribute('data-set-status') === status;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    updateProgressUI();
  }

  function setStatus(key, status) {
    if (!itemIndex.has(key) || !STATUS_LABELS.hasOwnProperty(status)) return;
    if (status === 'todo') statuses.delete(key);
    else statuses.set(key, status);
    saveStatuses();
    refreshStatusUI(key);
    refreshSectionPushAfterStatusChange(key);
    showToast('已标记为「' + STATUS_LABELS[status] + '」');
    if (state.route.name === 'status' && state.route.status !== status) {
      handleRoute();
    }
  }

  function resetStatuses() {
    if (!statuses.size) {
      showToast('还没有标注学习状态');
      return;
    }
    if (!window.confirm('确定清除全部学习状态吗？此操作不可恢复。')) return;
    statuses.clear();
    saveStatuses();
    try {
      localStorage.removeItem(LEGACY_MASTERY_KEY);
    } catch (error) {
      /* ignore */
    }
    handleRoute();
    showToast('全部学习状态已清除');
  }

  /* ---------- 每日打卡 ---------- */

  function dateKey(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function addDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  function loadCheckins() {
    try {
      var raw = localStorage.getItem(CHECKIN_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      var unique = [];
      parsed.forEach(function (value) {
        if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && unique.indexOf(value) === -1) unique.push(value);
      });
      unique.sort();
      return unique;
    } catch (error) {
      return [];
    }
  }

  function saveCheckins() {
    try {
      localStorage.setItem(CHECKIN_KEY, JSON.stringify(checkins));
    } catch (error) {
      /* ignore */
    }
    notifyLearningDataChanged(CHECKIN_KEY);
  }

  function hasCheckedToday() {
    return checkins.indexOf(dateKey(new Date())) !== -1;
  }

  function currentStreak() {
    var cursor = new Date();
    if (!hasCheckedToday()) cursor = addDays(cursor, -1);
    var streak = 0;
    while (checkins.indexOf(dateKey(cursor)) !== -1) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function updateCheckinButton() {
    if (!ui.checkinBtn) return;
    var checked = hasCheckedToday();
    ui.checkinBtn.classList.toggle('is-checked', checked);
    if (ui.checkinLabel) ui.checkinLabel.textContent = checked ? '已打卡' : '打卡';
    var label = checked ? '学习打卡，今日已打卡' : '学习打卡，今日未打卡';
    ui.checkinBtn.setAttribute('aria-label', label);
    ui.checkinBtn.setAttribute('title', label);
  }

  function reconcilePlanCheckins() {
    var todayKey = dateKey(new Date());
    var changed = false;
    Object.keys(dailyPlans).forEach(function (date) {
      var entry = dailyPlans[date];
      if (!entry || !Array.isArray(entry.blocks) || !entry.blocks.length) return;
      if (date > todayKey) return;
      var complete = entry.blocks.every(function (block) { return block.done === true; });
      var index = checkins.indexOf(date);
      if (complete) {
        if (index === -1) {
          checkins.push(date);
          changed = true;
        }
      } else if (date < todayKey && index !== -1) {
        checkins.splice(index, 1);
        changed = true;
      }
    });
    if (changed) {
      checkins.sort();
      saveCheckins();
      updateCheckinButton();
      if (ui.checkinModal && ui.checkinModal.classList.contains('is-open')) renderCheckinModal();
    }
    return changed;
  }

  function handlePlanDayBoundary() {
    var todayKey = dateKey(new Date());
    lastPlanDayKey = todayKey;
    reconcilePlanCheckins();
    updateCheckinButton();
    if (ui.checkinModal && ui.checkinModal.classList.contains('is-open')) renderCheckinModal();
    if (state.route.name === 'diary') renderDiary();
  }

  function scheduleMidnightPlanReconcile() {
    if (midnightPlanTimer) window.clearTimeout(midnightPlanTimer);
    var now = new Date();
    var next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 500);
    midnightPlanTimer = window.setTimeout(function () {
      handlePlanDayBoundary();
      scheduleMidnightPlanReconcile();
    }, Math.max(1000, next.getTime() - now.getTime()));
  }

  function focusCheckinPanel() {
    if (!ui.checkinPanel) return;
    try {
      ui.checkinPanel.focus({ preventScroll: true });
    } catch (error) {
      ui.checkinPanel.focus();
    }
  }

  function openCheckinModal() {
    closeNoteModal(false);
    closePlanModal(false);
    closeDrawer(false);
    closeMobileNav();
    renderCheckinModal();
    ui.checkinModal.classList.add('is-open');
    ui.checkinModal.setAttribute('aria-hidden', 'false');
    syncModalBodyLock();
    var closeButton = ui.checkinModal.querySelector('[data-close-checkin]');
    if (closeButton) {
      try {
        closeButton.focus({ preventScroll: true });
      } catch (error) {
        closeButton.focus();
      }
    }
  }

  function closeCheckinModal(restoreFocus) {
    if (!ui.checkinModal.classList.contains('is-open')) return;
    ui.checkinModal.classList.remove('is-open');
    ui.checkinModal.setAttribute('aria-hidden', 'true');
    syncModalBodyLock();
    if (restoreFocus !== false && ui.checkinBtn) {
      try {
        ui.checkinBtn.focus({ preventScroll: true });
      } catch (error) {
        ui.checkinBtn.focus();
      }
    }
  }

  function syncModalBodyLock() {
    var checkinOpen = ui.checkinModal && ui.checkinModal.classList.contains('is-open');
    var noteOpen = ui.noteModal && ui.noteModal.classList.contains('is-open');
    var planOpen = ui.planModal && ui.planModal.classList.contains('is-open');
    document.body.classList.toggle('modal-open', Boolean(checkinOpen || noteOpen || planOpen));
  }

  function isCheckinOpen() {
    return ui.checkinModal.classList.contains('is-open');
  }

  function renderCheckinModal() {
    if (!ui.checkinPanel) return;

    var today = new Date();
    var todayKey = dateKey(today);
    var checked = checkins.indexOf(todayKey) !== -1;
    var todayPlanBlocks = planBlocksForDate(todayKey);
    var todayHasPlan = todayPlanBlocks.length > 0;
    var todayPlanComplete = todayHasPlan && todayPlanBlocks.every(function (block) { return block.done === true; });
    var checkinHint = checked ? '今天已经完成打卡，明天继续保持。' : '点击按钮记录今天的学习；每天只记录一次。';
    if (todayHasPlan) {
      if (todayPlanComplete) {
        checkinHint = checked ? '今日日计划已全部完成，已自动打卡。' : '今日日计划已全部完成；点击打卡即可记录今天。';
      } else if (checked) {
        checkinHint = '今日日计划尚未全部完成；今晚 00:00 会取消这次打卡。';
      } else {
        checkinHint = '今日日计划尚未全部完成；完成全部计划会自动打卡，未完成时今晚 00:00 不会保留打卡。';
      }
    }
    var streak = currentStreak();
    var total = checkins.length;
    var year = today.getFullYear();
    var month = today.getMonth();
    var monthPrefix = year + '-' + pad2(month + 1);
    var monthCount = checkins.filter(function (value) { return value.indexOf(monthPrefix) === 0; }).length;
    var firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var checkedSet = new Set(checkins);
    var cells = [];

    for (var blank = 0; blank < firstWeekday; blank += 1) {
      cells.push('<div class="calendar-day is-empty" aria-hidden="true"></div>');
    }

    for (var day = 1; day <= daysInMonth; day += 1) {
      var dayKey = monthPrefix + '-' + pad2(day);
      var isToday = dayKey === todayKey;
      var isFuture = dayKey > todayKey;
      var isChecked = checkedSet.has(dayKey);
      var classes = 'calendar-day' + (isToday ? ' is-today' : '') + (isChecked ? ' is-checked' : '') + (isFuture ? ' is-future' : '');
      var aria = (month + 1) + '月' + day + '日' + (isToday ? '，今天' : '') + (isChecked ? '，已打卡' : (isFuture ? '' : '，未打卡'));
      cells.push('<div class="' + classes + '" role="img" aria-label="' + aria + '">' + day + '</div>');
    }

    while (cells.length % 7 !== 0) {
      cells.push('<div class="calendar-day is-empty" aria-hidden="true"></div>');
    }

    var weekdays = ['一', '二', '三', '四', '五', '六', '日'].map(function (value) {
      return '<div class="calendar-weekday">' + value + '</div>';
    }).join('');

    ui.checkinPanel.innerHTML =
      '<div class="checkin-head">' +
        '<div class="checkin-head-main">' +
          '<span class="checkin-head-icon" aria-hidden="true">' + ICON.calendar + '</span>' +
          '<div>' +
            '<p class="eyebrow">DAILY CHECK-IN</p>' +
            '<h2 id="checkinTitle">学习打卡</h2>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="icon-btn" data-close-checkin aria-label="关闭打卡">' + ICON.close + '</button>' +
      '</div>' +
      '<div class="checkin-stats">' +
        '<div class="checkin-stat"><strong>' + streak + '</strong><span>连续打卡（天）</span></div>' +
        '<div class="checkin-stat"><strong>' + total + '</strong><span>累计打卡（天）</span></div>' +
        '<div class="checkin-stat"><strong>' + monthCount + '</strong><span>本月打卡（天）</span></div>' +
      '</div>' +
      '<button type="button" class="btn checkin-submit ' + (checked ? 'btn-done' : 'btn-primary') + '" data-checkin-action' + (checked ? ' disabled' : '') + '>' + (checked ? '✓ 今日已打卡' : '今日打卡') + '</button>' +
      '<p class="checkin-hint">' + checkinHint + '</p>' +
      '<div class="checkin-calendar">' +
        '<div class="checkin-calendar-head"><span>' + year + '年' + (month + 1) + '月</span><span>本月已打卡 ' + monthCount + ' 天</span></div>' +
        '<div class="calendar-weekdays">' + weekdays + '</div>' +
        '<div class="calendar-grid">' + cells.join('') + '</div>' +
      '</div>' +
      '<div class="checkin-footer"><button type="button" class="link-btn" data-clear-checkins>清空打卡记录</button><span>记录仅保存在本机浏览器</span></div>';
  }

  function checkinToday() {
    var today = dateKey(new Date());
    if (checkins.indexOf(today) !== -1) {
      showToast('今天已经打过卡了');
      return;
    }
    checkins.push(today);
    checkins.sort();
    saveCheckins();
    updateCheckinButton();
    renderCheckinModal();
    if (state.route.name === 'diary') renderDiary();
    focusCheckinPanel();
    showToast('打卡成功，已连续打卡 ' + currentStreak() + ' 天');
  }

  function clearCheckins() {
    if (!checkins.length) {
      showToast('还没有打卡记录');
      return;
    }
    if (!window.confirm('确定清空全部打卡记录吗？此操作不可恢复。')) return;
    checkins = [];
    saveCheckins();
    updateCheckinButton();
    renderCheckinModal();
    if (state.route.name === 'diary') renderDiary();
    focusCheckinPanel();
    showToast('打卡记录已清空');
  }

  function onCheckinClick(event) {
    var closeButton = event.target.closest('[data-close-checkin]');
    if (closeButton) {
      closeCheckinModal(true);
      return;
    }
    var checkinButton = event.target.closest('[data-checkin-action]');
    if (checkinButton) {
      checkinToday();
      return;
    }
    var clearButton = event.target.closest('[data-clear-checkins]');
    if (clearButton) {
      clearCheckins();
    }
  }

  /* ---------- 学习日记 ---------- */

  function parseDateStrict(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    var parts = value.split('-').map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return null;
    return date;
  }

  function formatDiaryDate(value) {
    var date = parseDateStrict(value);
    if (!date) return String(value || '');
    return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日';
  }

  function validPlanClock(value) {
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function loadDailyPlans() {
    try {
      var raw = localStorage.getItem(PLAN_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      var clean = {};
      Object.keys(parsed).forEach(function (date) {
        if (!parseDateStrict(date)) return;
        var entry = parsed[date];
        if (!entry || !Array.isArray(entry.blocks)) return;
        var blocks = [];
        entry.blocks.forEach(function (block) {
          if (!block || typeof block.id !== 'string' || !block.id) return;
          var title = typeof block.title === 'string' ? block.title.trim() : '';
          if (!title) return;
          blocks.push({
            id: block.id,
            title: title,
            start: validPlanClock(block.start) ? block.start : '',
            end: validPlanClock(block.end) ? block.end : '',
            done: block.done === true,
            createdAt: Number(block.createdAt) || 0
          });
        });
        if (!blocks.length) return;
        sortPlanBlocks(blocks);
        clean[date] = {
          blocks: blocks,
          updatedAt: Number(entry.updatedAt) || 0
        };
      });
      return clean;
    } catch (error) {
      return {};
    }
  }

  function saveDailyPlans() {
    try {
      localStorage.setItem(PLAN_KEY, JSON.stringify(dailyPlans));
    } catch (error) {
      /* ignore */
    }
    notifyLearningDataChanged(PLAN_KEY);
  }

  function loadDiaryLayout() {
    var fallback = { notesCollapsed: false, planCollapsed: false, planDate: '' };
    try {
      var raw = localStorage.getItem(DIARY_LAYOUT_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;
      return {
        notesCollapsed: parsed.notesCollapsed === true,
        planCollapsed: parsed.planCollapsed === true,
        planDate: parseDateStrict(parsed.planDate) ? parsed.planDate : ''
      };
    } catch (error) {
      return fallback;
    }
  }

  function saveDiaryLayout() {
    try {
      localStorage.setItem(DIARY_LAYOUT_KEY, JSON.stringify({
        notesCollapsed: diaryLayout.notesCollapsed === true,
        planCollapsed: diaryLayout.planCollapsed === true,
        planDate: parseDateStrict(state.planDate) ? state.planDate : dateKey(new Date())
      }));
    } catch (error) {
      /* ignore */
    }
    notifyLearningDataChanged(DIARY_LAYOUT_KEY);
  }

  function sortPlanBlocks(blocks) {
    blocks.sort(function (a, b) {
      var aStart = validPlanClock(a.start) ? a.start : '99:99';
      var bStart = validPlanClock(b.start) ? b.start : '99:99';
      if (aStart !== bStart) return aStart < bStart ? -1 : 1;
      var aEnd = validPlanClock(a.end) ? a.end : '99:99';
      var bEnd = validPlanClock(b.end) ? b.end : '99:99';
      if (aEnd !== bEnd) return aEnd < bEnd ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0);
    });
    return blocks;
  }

  function planBlocksForDate(date) {
    var entry = dailyPlans[date];
    return entry && Array.isArray(entry.blocks) ? sortPlanBlocks(entry.blocks.slice()) : [];
  }

  function hasDailyPlan(date) {
    var entry = dailyPlans[date];
    return Boolean(entry && Array.isArray(entry.blocks) && entry.blocks.length);
  }

  function isDailyPlanComplete(date) {
    var entry = dailyPlans[date];
    return Boolean(entry && Array.isArray(entry.blocks) && entry.blocks.length && entry.blocks.every(function (block) {
      return block.done === true;
    }));
  }

  function planTimeLabel(block) {
    if (validPlanClock(block.start) && validPlanClock(block.end)) return block.start + '–' + block.end;
    if (validPlanClock(block.start)) return block.start + ' 开始';
    if (validPlanClock(block.end)) return block.end + ' 截止';
    return '未设时间';
  }

  function diaryWeekday(value) {
    var date = parseDateStrict(value);
    if (!date) return '';
    return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][date.getDay()];
  }

  function formatClock(timestamp) {
    var date = new Date(timestamp);
    if (isNaN(date.getTime())) return '';
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function formatFileSize(bytes) {
    var size = Number(bytes) || 0;
    if (size < 1024) return size + ' B';
    if (size < 1024 * 1024) return (size / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    if (size < 1024 * 1024 * 1024) return (size / (1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' MB';
    return (size / (1024 * 1024 * 1024)).toFixed(1).replace(/\.0$/, '') + ' GB';
  }

  function makeId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function compareDiaryNotes(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  }

  function sortDiaryNotes() {
    diaryNotes.sort(compareDiaryNotes);
  }

  function openDiaryDb() {
    if (diaryDbPromise) return diaryDbPromise;
    diaryDbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('当前浏览器不支持 IndexedDB'));
        return;
      }
      var blocked = false;
      var request = window.indexedDB.open(NOTE_DB_NAME, 1);
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
      };
      request.onsuccess = function () {
        var db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = function () {
          db.close();
          diaryDbPromise = null;
        };
        resolve(db);
      };
      request.onerror = function () {
        diaryDbPromise = null;
        reject(request.error || new Error('无法打开日记数据库'));
      };
      request.onblocked = function () {
        blocked = true;
        diaryDbPromise = null;
        reject(new Error('日记数据库被其他页面占用'));
      };
    });
    return diaryDbPromise;
  }

  function idbGetAll(storeName) {
    return openDiaryDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
        request.onsuccess = function () {
          resolve(request.result || []);
        };
        request.onerror = function () {
          reject(request.error || new Error('读取记录失败'));
        };
      });
    });
  }

  function idbGetRecord(storeName, id) {
    return openDiaryDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction(storeName, 'readonly').objectStore(storeName).get(id);
        request.onsuccess = function () {
          resolve(request.result || null);
        };
        request.onerror = function () {
          reject(request.error || new Error('读取记录失败'));
        };
      });
    });
  }

  function idbSaveNote(note, newFileRecords, removedFileIds) {
    return openDiaryDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(['notes', 'files'], 'readwrite');
        transaction.objectStore('notes').put(note);
        var filesStore = transaction.objectStore('files');
        (newFileRecords || []).forEach(function (record) {
          filesStore.put(record);
        });
        (removedFileIds || []).forEach(function (id) {
          filesStore.delete(id);
        });
        transaction.oncomplete = function () {
          notifyLearningDataChanged('skills-diary-db');
          resolve();
        };
        transaction.onerror = function () {
          reject(transaction.error || new Error('保存日记失败'));
        };
        transaction.onabort = function () {
          reject(transaction.error || new Error('保存日记被中止'));
        };
      });
    });
  }

  function idbDeleteNote(note) {
    return openDiaryDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction(['notes', 'files'], 'readwrite');
        transaction.objectStore('notes').delete(note.id);
        var filesStore = transaction.objectStore('files');
        (note.files || []).forEach(function (file) {
          filesStore.delete(file.id);
        });
        transaction.oncomplete = function () {
          notifyLearningDataChanged('skills-diary-db');
          resolve();
        };
        transaction.onerror = function () {
          reject(transaction.error || new Error('删除日记失败'));
        };
        transaction.onabort = function () {
          reject(transaction.error || new Error('删除日记被中止'));
        };
      });
    });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(reader.result);
      };
      reader.onerror = function () {
        reject(reader.error || new Error('读取附件失败'));
      };
      reader.readAsDataURL(blob);
    });
  }

  function dataUrlToBlob(dataUrl) {
    return new Promise(function (resolve, reject) {
      try {
        var parts = String(dataUrl).split(',');
        if (parts.length < 2) throw new Error('附件数据格式错误');
        var mimeMatch = /^data:([^;]+)/i.exec(parts[0]);
        var mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
        var binary = atob(parts[1]);
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        resolve(new Blob([bytes], { type: mime }));
      } catch (error) {
        reject(error);
      }
    });
  }

  function collectBackupData() {
    var localStorageData = {};
    try {
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (key && key.indexOf('skills-') === 0) {
          localStorageData[key] = localStorage.getItem(key);
        }
      }
    } catch (error) {
      return Promise.reject(error);
    }
    return Promise.all([idbGetAll('notes'), idbGetAll('files')]).then(function (results) {
      var notes = results[0];
      var files = results[1];
      return Promise.all(files.map(function (record) {
        var copy = {
          id: record.id,
          name: record.name,
          type: record.type,
          size: record.size,
          noteId: record.noteId,
          blob: null
        };
        if (!record.blob) return copy;
        return blobToDataUrl(record.blob).then(function (dataUrl) {
          copy.blob = dataUrl;
          return copy;
        });
      })).then(function (serializedFiles) {
        return {
          app: 'skills',
          version: 1,
          exportedAt: new Date().toISOString(),
          localStorage: localStorageData,
          diary: {
            notes: notes,
            files: serializedFiles
          }
        };
      });
    });
  }

  function backupFileName() {
    var date = new Date();
    function pad(value) {
      return value < 10 ? '0' + value : String(value);
    }
    return 'skills-backup-' + date.getFullYear() + pad(date.getMonth() + 1) + pad(date.getDate()) +
      '-' + pad(date.getHours()) + pad(date.getMinutes()) + pad(date.getSeconds()) + '.json';
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.parentNode.removeChild(link);
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function exportBackupData() {
    if (backupBusy) {
      showToast('正在处理，请稍候');
      return;
    }
    backupBusy = true;
    showToast('正在打包学习数据…');
    collectBackupData().then(function (data) {
      var blob = new Blob([JSON.stringify(data)], { type: 'application/json;charset=utf-8' });
      downloadBlob(blob, backupFileName());
      showToast('备份已导出：' + data.diary.notes.length + ' 篇日记');
    }).catch(function () {
      showToast('备份失败，请稍后再试');
    }).finally(function () {
      backupBusy = false;
    });
  }

  function restoreDiaryData(diary) {
    var notes = diary && Array.isArray(diary.notes) ? diary.notes : [];
    var sourceFiles = diary && Array.isArray(diary.files) ? diary.files : [];
    return Promise.all(sourceFiles.map(function (record) {
      if (!record || !record.blob) return Promise.resolve(null);
      return dataUrlToBlob(record.blob).then(function (blob) {
        return {
          id: record.id,
          name: record.name,
          type: record.type,
          size: record.size,
          noteId: record.noteId,
          blob: blob
        };
      });
    })).then(function (restoredFiles) {
      var files = restoredFiles.filter(Boolean);
      return openDiaryDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var transaction = db.transaction(['notes', 'files'], 'readwrite');
          var notesStore = transaction.objectStore('notes');
          var filesStore = transaction.objectStore('files');
          notesStore.clear();
          filesStore.clear();
          notes.forEach(function (note) {
            notesStore.put(note);
          });
          files.forEach(function (file) {
            filesStore.put(file);
          });
          transaction.oncomplete = function () {
            resolve();
          };
          transaction.onerror = function () {
            reject(transaction.error || new Error('恢复日记失败'));
          };
          transaction.onabort = function () {
            reject(transaction.error || new Error('恢复日记被中止'));
          };
        });
      });
    });
  }

  function restoreBackupData(data) {
    var stored = data.localStorage && typeof data.localStorage === 'object' ? data.localStorage : {};
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (key && key.indexOf('skills-') === 0) keys.push(key);
      }
      keys.forEach(function (item) {
        localStorage.removeItem(item);
      });
      Object.keys(stored).forEach(function (key) {
        if (key.indexOf('skills-') === 0 && typeof stored[key] === 'string') {
          localStorage.setItem(key, stored[key]);
        }
      });
    } catch (error) {
      return Promise.reject(error);
    }
    return restoreDiaryData(data.diary || {}).then(function () {
      notifyLearningDataChanged('skills-backup-restore');
      showToast('备份已恢复，正在刷新…');
      window.setTimeout(function () {
        window.location.reload();
      }, 400);
    });
  }

  function onBackupFileSelected(event) {
    var input = event.target;
    var file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    if (backupBusy) {
      showToast('正在处理，请稍候');
      return;
    }
    backupBusy = true;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try {
        data = JSON.parse(String(reader.result));
      } catch (error) {
        backupBusy = false;
        showToast('不是有效的备份文件');
        return;
      }
      if (!data || data.app !== 'skills' || data.version !== 1 || !data.localStorage || !data.diary) {
        backupBusy = false;
        showToast('不是有效的 Skills 备份文件');
        return;
      }
      if (!window.confirm('恢复备份会覆盖当前浏览器里的学习状态、打卡记录、已学推送和日记，确定继续吗？')) {
        backupBusy = false;
        return;
      }
      restoreBackupData(data).catch(function () {
        backupBusy = false;
        showToast('恢复失败，请检查备份文件');
      });
    };
    reader.onerror = function () {
      backupBusy = false;
      showToast('读取备份文件失败');
    };
    reader.readAsText(file);
  }

  function triggerBackupImport() {
    if (backupBusy) {
      showToast('正在处理，请稍候');
      return;
    }
    if (!ui.backupInput) {
      showToast('当前浏览器不支持文件选择');
      return;
    }
    ui.backupInput.value = '';
    ui.backupInput.click();
  }

  function diaryCountLabel() {
    if (diaryLoadError) return '—';
    if (!diaryLoaded) return '…';
    return diaryNotes.length.toLocaleString('zh-CN');
  }

  function updateDiaryCountsUI() {
    var label = diaryCountLabel();
    document.querySelectorAll('[data-diary-count]').forEach(function (element) {
      element.textContent = label;
    });
  }

  function ensureDiaryLoaded() {
    if (diaryLoaded) return Promise.resolve();
    if (diaryLoadPromise) return diaryLoadPromise;
    diaryLoadPromise = idbGetAll('notes').then(function (notes) {
      diaryNotes = notes.slice().sort(compareDiaryNotes);
      diaryLoaded = true;
      diaryLoadError = null;
      updateDiaryCountsUI();
      if (state.route.name === 'diary') renderDiary();
    }).catch(function (error) {
      diaryLoadError = error || new Error('读取日记失败');
      updateDiaryCountsUI();
      if (state.route.name === 'diary') renderDiary();
      throw diaryLoadError;
    });
    return diaryLoadPromise;
  }

  function moduleKey(domainId, sectionId) {
    return domainId + '|' + sectionId;
  }

  function parseModuleKey(value) {
    var text = String(value || '');
    var index = text.indexOf('|');
    if (index === -1) return null;
    var domainId = text.slice(0, index);
    var sectionId = text.slice(index + 1);
    var domain = domainsById.get(domainId);
    if (!domain) return null;
    var section = domain.sections.find(function (item) {
      return item.id === sectionId;
    });
    if (!section) return null;
    return { domainId: domainId, sectionId: sectionId, domain: domain, section: section };
  }

  function moduleSelectOptions(selectedValue, includeAll) {
    var html = includeAll
      ? '<option value="all"' + (selectedValue === 'all' ? ' selected' : '') + '>全部模块</option>'
      : '<option value=""' + (!selectedValue ? ' selected' : '') + '>请选择所属模块</option>';

    DATA.forEach(function (domain) {
      html += '<optgroup label="' + escapeAttr(shortTitle(domain)) + '">';
      domain.sections.forEach(function (section, index) {
        var value = moduleKey(domain.id, section.id);
        html += '<option value="' + escapeAttr(value) + '"' + (value === selectedValue ? ' selected' : '') + '>' +
          pad2(section.num || index + 1) + ' ' + escapeHtml(section.title) + '</option>';
      });
      html += '</optgroup>';
    });

    return html;
  }

  function groupSelectOptions(moduleValue, selectedGroupId, emptyLabel) {
    var parsed = parseModuleKey(moduleValue);
    var groups = parsed ? parsed.section.groups : [];
    var html = '<option value=""' + (!selectedGroupId ? ' selected' : '') + '>' + escapeHtml(emptyLabel || '选择最小模块') + '</option>';
    groups.forEach(function (group) {
      html += '<option value="' + escapeAttr(group.id) + '"' + (group.id === selectedGroupId ? ' selected' : '') + '>' + escapeHtml(group.title) + '</option>';
    });
    return html;
  }

  function refreshNoteGroupSelect() {
    var moduleInput = ui.noteModalPanel.querySelector('#noteModule');
    var groupSelect = ui.noteModalPanel.querySelector('#noteGroup');
    if (!moduleInput || !groupSelect) return;
    var parsed = parseModuleKey(moduleInput.value);
    groupSelect.innerHTML = groupSelectOptions(moduleInput.value, '', parsed ? '选择最小模块（可选）' : '请先选择所属模块');
    groupSelect.disabled = !parsed;
  }

  function getFilteredDiaryNotes() {
    return diaryNotes.filter(function (note) {
      if (state.diaryFilters.date && note.date !== state.diaryFilters.date) return false;
      if (state.diaryFilters.module !== 'all' && moduleKey(note.domainId, note.sectionId) !== state.diaryFilters.module) return false;
      if (state.diaryFilters.group && note.groupId !== state.diaryFilters.group) return false;
      return true;
    });
  }

  function groupDiaryNotesByDate(notes) {
    var groups = [];
    var indexByDate = {};
    notes.forEach(function (note) {
      if (indexByDate[note.date] === undefined) {
        indexByDate[note.date] = groups.length;
        groups.push({ date: note.date, notes: [] });
      }
      groups[indexByDate[note.date]].notes.push(note);
    });
    return groups;
  }

  function resolveNoteModule(note) {
    var domain = domainsById.get(note.domainId);
    var section = domain ? domain.sections.find(function (item) { return item.id === note.sectionId; }) : null;
    var group = null;
    if (section && note.groupId) {
      group = section.groups.find(function (item) { return item.id === note.groupId; }) || null;
    }
    return { domain: domain, section: section, group: group };
  }

  function diaryNoteModuleMarkup(note) {
    var info = resolveNoteModule(note);
    if (!info.domain || !info.section) {
      return '<span class="note-module note-module-missing">未知模块</span>';
    }
    var href = '#/' + info.domain.id + '/section/' + info.section.id;
    if (info.group) href += '?group=' + encodeURIComponent(info.group.id);
    var text = info.group
      ? '<span class="note-module-parent">' + escapeHtml(info.section.title) + '</span>' +
        '<span class="note-module-sep" aria-hidden="true">›</span>' +
        '<span class="note-module-leaf">' + escapeHtml(info.group.title) + '</span>'
      : '<span class="note-module-leaf">' + escapeHtml(info.section.title) + '</span>';
    return '<a class="note-module domain-' + info.domain.id + '" href="' + escapeAttr(href) + '" title="' + escapeAttr(info.group ? info.section.title + ' / ' + info.group.title : info.section.title) + '">' +
      miniMarkMarkup(info.domain.id) +
      '<span class="note-module-copy">' + text + '</span>' +
    '</a>';
  }

  function diaryLinkListMarkup(links) {
    if (!links || !links.length) return '';
    return '<div class="diary-note-section">' +
      '<span class="diary-note-subtitle">关联链接</span>' +
      '<ul class="diary-link-list">' + links.map(function (link) {
        var url = String(link.url || '');
        var internal = url.charAt(0) === '#' || url.charAt(0) === '/';
        return '<li><a href="' + escapeAttr(url) + '"' + (internal ? '' : ' target="_blank" rel="noopener"') + ' title="' + escapeAttr(url) + '">' + escapeHtml(link.label || url) + '</a></li>';
      }).join('') + '</ul>' +
    '</div>';
  }

  function diaryFileListMarkup(files) {
    if (!files || !files.length) return '';
    return '<div class="diary-note-section">' +
      '<span class="diary-note-subtitle">附件</span>' +
      '<div class="diary-file-list">' + files.map(function (file) {
        return '<button type="button" class="diary-file" data-download-file="' + escapeAttr(file.id) + '" title="点击下载附件">' +
          ICON.paperclip +
          '<span class="diary-file-name">' + escapeHtml(file.name) + '</span>' +
          '<span class="diary-file-size">' + formatFileSize(file.size) + '</span>' +
        '</button>';
      }).join('') + '</div>' +
    '</div>';
  }

  function diaryNoteMarkup(note, options) {
    var domain = domainsById.get(note.domainId);
    var created = note.createdAt ? formatClock(note.createdAt) : '';
    var showDate = Boolean(options && options.showDate);
    var dateLabel = showDate
      ? '<span class="diary-note-date">' + escapeHtml(formatDiaryDate(note.date)) + (diaryWeekday(note.date) ? ' · ' + escapeHtml(diaryWeekday(note.date)) : '') + '</span>'
      : '';
    return '<article class="diary-note' + (domain ? ' domain-' + domain.id : '') + (note.pinned ? ' is-pinned' : '') + '" data-note-id="' + escapeAttr(note.id) + '">' +
      '<div class="diary-note-head">' +
        diaryNoteModuleMarkup(note) +
        '<div class="diary-note-meta">' +
          dateLabel +
          (created ? '<span class="diary-note-time">' + created + '</span>' : '') +
          '<button type="button" class="link-btn diary-pin-btn" data-toggle-pin="' + escapeAttr(note.id) + '">' + (note.pinned ? '取消置顶' : '置顶') + '</button>' +
          '<button type="button" class="link-btn" data-edit-note="' + escapeAttr(note.id) + '">编辑</button>' +
          '<button type="button" class="link-btn" data-delete-note="' + escapeAttr(note.id) + '">删除</button>' +
        '</div>' +
      '</div>' +
      (note.title ? '<h3 class="diary-note-title">' + escapeHtml(note.title) + '</h3>' : '') +
      (note.content ? '<p class="diary-note-content">' + escapeHtml(note.content) + '</p>' : '') +
      diaryLinkListMarkup(note.links) +
      diaryFileListMarkup(note.files) +
    '</article>';
  }

  function diaryDayMarkup(date, notes) {
    return '<section class="diary-day" data-diary-date="' + escapeAttr(date) + '">' +
      '<header class="diary-day-head">' +
        '<div class="diary-day-title">' +
          '<h2>' + escapeHtml(formatDiaryDate(date)) + '</h2>' +
          '<span>' + escapeHtml(diaryWeekday(date)) + '</span>' +
        '</div>' +
        '<div class="diary-day-actions">' +
          '<span class="group-count">' + notes.length + ' 篇</span>' +
          '<button type="button" class="btn btn-small" data-new-note-date="' + escapeAttr(date) + '">＋ 写笔记</button>' +
        '</div>' +
      '</header>' +
      '<div class="diary-day-notes">' + notes.map(function (note) { return diaryNoteMarkup(note); }).join('') + '</div>' +
    '</section>';
  }

  function diaryPanelHeadMarkup(panel, title, icon, summary, collapsed, bodyId) {
    var label = (collapsed ? '展开' : '收起') + title;
    return '<header class="diary-panel-head">' +
      '<div class="diary-panel-title">' +
        '<span class="diary-panel-icon" aria-hidden="true">' + icon + '</span>' +
        '<div class="diary-panel-title-copy">' +
          '<h2>' + escapeHtml(title) + '</h2>' +
          (summary ? '<span class="diary-panel-summary">' + escapeHtml(summary) + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<button type="button" class="diary-collapse-btn" data-action="toggle-diary-panel" data-panel="' + escapeAttr(panel) + '" aria-controls="' + escapeAttr(bodyId) + '" aria-expanded="' + (collapsed ? 'false' : 'true') + '" aria-label="' + escapeAttr(label) + '">' + (collapsed ? '展开' : '收起') + '</button>' +
    '</header>';
  }

  function diaryEmptyMarkup(mode) {
    if (mode === 'filtered') {
      return '<div class="empty-state diary-empty">' +
        '<div class="empty-icon">' + ICON.notebook + '</div>' +
        '<h2>这一页，暂时没有字</h2>' +
        '<p>这一段日子，暂时空着。</p>' +
        '<div class="empty-suggestions">' +
          '<button type="button" class="btn btn-small" data-action="clear-diary-filters">清除筛选</button>' +
          '<button type="button" class="btn btn-small btn-primary" data-action="new-note">写一篇</button>' +
        '</div>' +
      '</div>';
    }

    return '<div class="empty-state diary-empty">' +
      '<div class="empty-icon">' + ICON.notebook + '</div>' +
      '<h2>这本日记，还空着</h2>' +
      '<p>第一页总是最安静的。挑一个日子，从一句话开始。</p>' +
      '<div class="empty-suggestions">' +
        '<button type="button" class="btn btn-primary" data-action="new-note">写下第一笔</button>' +
      '</div>' +
    '</div>';
  }

  function planStatusText(date) {
    if (!hasDailyPlan(date)) return '未设置计划';
    var complete = isDailyPlanComplete(date);
    var today = dateKey(new Date());
    var checked = checkins.indexOf(date) !== -1;
    if (date < today) {
      if (complete) return checked ? '全部完成 · 已自动打卡' : '全部完成 · 未打卡';
      return checked ? '未完成 · 待取消打卡' : '未完成 · 当日打卡已取消';
    }
    if (date === today) {
      if (complete) return checked ? '全部完成 · 已自动打卡' : '全部完成 · 未打卡';
      return checked ? '未完成 · 今晚 00:00 取消打卡' : '进行中 · 全部完成自动打卡';
    }
    return complete ? '已全部完成' : '待完成';
  }

  function planPanelBodyMarkup() {
    var date = parseDateStrict(state.planDate) ? state.planDate : dateKey(new Date());
    state.planDate = date;
    var blocks = planBlocksForDate(date);
    var doneCount = blocks.filter(function (block) { return block.done === true; }).length;
    var complete = Boolean(blocks.length && doneCount === blocks.length);
    var editingBlock = state.planEditingId ? blocks.find(function (block) { return block.id === state.planEditingId; }) : null;
    if (!editingBlock) state.planEditingId = null;
    var statusText = planStatusText(date);
    var statusClass = complete ? ' is-complete' : (blocks.length ? ' is-incomplete' : '');
    var weekday = diaryWeekday(date);
    var editing = Boolean(editingBlock);

    var formMarkup =
      '<form class="plan-form" data-plan-form autocomplete="off">' +
        '<div class="plan-form-head">' +
          '<h3>' + (editing ? '编辑计划' : '添加计划') + '</h3>' +
          (editing ? '<button type="button" class="link-btn" data-action="cancel-plan-edit">取消</button>' : '') +
        '</div>' +
        '<div class="plan-form-times">' +
          '<label class="plan-field"><span>开始</span><input type="time" data-plan-field="start" value="' + escapeAttr(editing ? editingBlock.start : '') + '"></label>' +
          '<span class="plan-time-sep" aria-hidden="true">至</span>' +
          '<label class="plan-field"><span>结束</span><input type="time" data-plan-field="end" value="' + escapeAttr(editing ? editingBlock.end : '') + '"></label>' +
        '</div>' +
        '<label class="plan-field plan-title-field"><span>计划内容</span><input type="text" data-plan-field="title" maxlength="120" placeholder="例如：复习第三章、完成习题" value="' + escapeAttr(editing ? editingBlock.title : '') + '"></label>' +
        '<div class="plan-form-actions">' +
          '<button type="submit" class="btn btn-small btn-primary">' + (editing ? '保存修改' : '＋ 添加计划') + '</button>' +
        '</div>' +
      '</form>';

    var listMarkup = blocks.length
      ? '<div class="plan-block-list">' + blocks.map(function (block) {
          return '<div class="plan-block' + (block.done ? ' is-done' : '') + '">' +
            '<label class="plan-block-check">' +
              '<input type="checkbox" data-plan-toggle="' + escapeAttr(block.id) + '" aria-label="标记完成：' + escapeAttr(block.title) + '"' + (block.done ? ' checked' : '') + '>' +
            '</label>' +
            '<div class="plan-block-copy">' +
              '<span class="plan-block-time">' + escapeHtml(planTimeLabel(block)) + '</span>' +
              '<span class="plan-block-title">' + escapeHtml(block.title) + '</span>' +
            '</div>' +
            '<div class="plan-block-actions">' +
              '<button type="button" class="link-btn" data-action="edit-plan-block" data-plan-id="' + escapeAttr(block.id) + '">编辑</button>' +
              '<button type="button" class="link-btn" data-action="delete-plan-block" data-plan-id="' + escapeAttr(block.id) + '">删除</button>' +
            '</div>' +
          '</div>';
        }).join('') + '</div>'
      : '<div class="plan-empty">这一天还没有计划，添加第一条吧。</div>';

    return '<div class="plan-date-row">' +
        '<label class="plan-date-field"><span>日期</span><input type="date" id="diaryPlanDate" value="' + escapeAttr(date) + '"></label>' +
        '<button type="button" class="btn btn-small" data-action="plan-today">今天</button>' +
        '<span class="plan-date-weekday">' + escapeHtml(weekday) + '</span>' +
      '</div>' +
      '<div class="plan-summary">' +
        '<span class="plan-progress">' + (blocks.length ? '<strong>' + doneCount + '</strong> / ' + blocks.length + ' 完成' : '暂无计划') + '</span>' +
        '<span class="plan-status' + statusClass + '">' + escapeHtml(statusText) + '</span>' +
      '</div>' +
      formMarkup +
      listMarkup +
      '<p class="plan-rule">有日计划的日期，全部完成会自动打卡；未全部完成时，无法完成当日打卡。没有日计划仍按自主打卡的方式进行。</p>';
  }

  function renderDiaryLoading() {
    setPageTitle('学习日记 · Skills 硬技能体系');
    ui.main.innerHTML = '<div class="view diary-view"><div class="empty-state diary-loading">' +
      '<div class="empty-icon">' + ICON.notebook + '</div>' +
      '<h2>正在读取学习日记…</h2>' +
      '<p>正在打开本机浏览器中的日记数据库。</p>' +
    '</div>' + siteFooterMarkup() + '</div>';
  }

  function renderDiaryError() {
    setPageTitle('学习日记 · Skills 硬技能体系');
    ui.main.innerHTML = '<div class="view diary-view">' +
      '<div class="empty-state diary-empty">' +
        '<div class="empty-icon">' + ICON.notebook + '</div>' +
        '<h2>无法读取学习日记</h2>' +
        '<p>浏览器可能禁用了本地存储，或 IndexedDB 当前不可用。请检查浏览器设置后刷新页面。</p>' +
        '<div class="empty-suggestions"><a href="#/">返回总览</a></div>' +
      '</div>' +
      siteFooterMarkup() +
    '</div>';
  }

  function noteMatchesDiaryFilters(note) {
    if (state.diaryFilters.date && note.date !== state.diaryFilters.date) return false;
    if (state.diaryFilters.module !== 'all' && moduleKey(note.domainId, note.sectionId) !== state.diaryFilters.module) return false;
    if (state.diaryFilters.group && note.groupId !== state.diaryFilters.group) return false;
    return true;
  }

  function renderDiary() {
    if (state.route.name !== 'diary') return;
    if (diaryLoadError) {
      renderDiaryError();
      return;
    }
    if (!diaryLoaded) {
      renderDiaryLoading();
      ensureDiaryLoaded().catch(function () {});
      return;
    }

    if (state.diaryFilters.module === 'all') {
      state.diaryFilters.group = '';
    } else if (state.diaryFilters.group) {
      var filterModule = parseModuleKey(state.diaryFilters.module);
      var groupExists = filterModule && filterModule.section.groups.some(function (group) {
        return group.id === state.diaryFilters.group;
      });
      if (!groupExists) state.diaryFilters.group = '';
    }

    var totalNotes = diaryNotes.length;
    var totalDays = new Set(diaryNotes.map(function (note) { return note.date; })).size;
    var totalPlanDays = Object.keys(dailyPlans).filter(function (date) { return hasDailyPlan(date); }).length;
    var filteredNotes = getFilteredDiaryNotes();
    var pinnedNotes = filteredNotes.filter(function (note) { return note.pinned === true; });
    var regularNotes = filteredNotes.filter(function (note) { return note.pinned !== true; });
    var groups = groupDiaryNotesByDate(regularNotes);
    var filtersActive = Boolean(state.diaryFilters.date) || state.diaryFilters.module !== 'all' || Boolean(state.diaryFilters.group);
    var notesContent;
    if (filteredNotes.length) {
      notesContent = '';
      if (pinnedNotes.length) {
        notesContent += '<section class="diary-pinned-section">' +
          '<div class="diary-pinned-head">' +
            '<span class="diary-pinned-label">置顶</span>' +
            '<span>' + pinnedNotes.length.toLocaleString('zh-CN') + ' 篇</span>' +
          '</div>' +
          '<div class="diary-pinned-list">' + pinnedNotes.map(function (note) {
            return diaryNoteMarkup(note, { showDate: true });
          }).join('') + '</div>' +
        '</section>';
      }
      if (groups.length) {
        notesContent += '<div class="diary-timeline">' + groups.map(function (group) {
          return diaryDayMarkup(group.date, group.notes);
        }).join('') + '</div>';
      }
    } else {
      notesContent = diaryEmptyMarkup(totalNotes > 0 && filtersActive ? 'filtered' : 'empty');
    }

    var moduleFilterDisabled = state.diaryFilters.module === 'all';
    var toolbar = totalNotes > 0
      ? '<div class="diary-toolbar">' +
          '<label class="diary-filter"><span>日期</span><input type="date" id="diaryFilterDate" value="' + escapeAttr(state.diaryFilters.date) + '"></label>' +
          '<label class="diary-filter"><span>模块</span><select id="diaryFilterModule">' + moduleSelectOptions(state.diaryFilters.module, true) + '</select></label>' +
          '<label class="diary-filter"><span>最小模块</span><select id="diaryFilterGroup"' + (moduleFilterDisabled ? ' disabled' : '') + '>' + groupSelectOptions(state.diaryFilters.module, state.diaryFilters.group, moduleFilterDisabled ? '先选择模块' : '全部最小模块') + '</select></label>' +
          '<button type="button" class="btn btn-small" data-action="clear-diary-filters">清除筛选</button>' +
          '<span class="diary-toolbar-count">显示 <strong>' + filteredNotes.length.toLocaleString('zh-CN') + '</strong> / ' + totalNotes.toLocaleString('zh-CN') + ' 篇</span>' +
        '</div>'
      : '';

    var planDate = parseDateStrict(state.planDate) ? state.planDate : dateKey(new Date());
    var planBlocks = planBlocksForDate(planDate);
    var planDoneCount = planBlocks.filter(function (block) { return block.done === true; }).length;
    var planSummary = planBlocks.length ? planDoneCount + ' / ' + planBlocks.length + ' 完成' : '暂无计划';
    var notesCollapsed = diaryLayout.notesCollapsed === true;
    var planCollapsed = diaryLayout.planCollapsed === true;
    var workspaceClass = 'diary-workspace' +
      (notesCollapsed ? ' is-notes-collapsed' : '') +
      (planCollapsed ? ' is-plan-collapsed' : '');
    var notesPanel = '<section class="diary-panel diary-notes-panel' + (notesCollapsed ? ' is-collapsed' : '') + '" aria-label="日记栏">' +
      diaryPanelHeadMarkup('notes', '日记', ICON.notebook, filteredNotes.length.toLocaleString('zh-CN') + ' 篇', notesCollapsed, 'diaryNotesBody') +
      '<div class="diary-panel-body" id="diaryNotesBody"' + (notesCollapsed ? ' hidden' : '') + '>' +
        toolbar +
        notesContent +
      '</div>' +
    '</section>';
    var planPanel = '<section class="diary-panel diary-plan-panel' + (planCollapsed ? ' is-collapsed' : '') + '" aria-label="日计划栏">' +
      diaryPanelHeadMarkup('plan', '日计划', ICON.calendar, planSummary, planCollapsed, 'diaryPlanBody') +
      '<div class="diary-panel-body" id="diaryPlanBody"' + (planCollapsed ? ' hidden' : '') + '>' +
        planPanelBodyMarkup() +
      '</div>' +
    '</section>';

    ui.main.innerHTML =
      '<div class="view diary-view">' +
        breadcrumbMarkup([
          { label: '总览', href: '#/' },
          { label: '学习日记' }
        ]) +
        '<header class="page-head diary-head">' +
          '<div class="diary-head-copy">' +
            '<p class="eyebrow">DAYBOOK · 手记</p>' +
            '<h1 class="page-title">学习日记</h1>' +
            '<p class="diary-motto">把今天，写进一页纸里。</p>' +
            '<div class="meta-row">' +
              '<span class="meta-chip"><strong>' + totalNotes.toLocaleString('zh-CN') + '</strong> 篇笔记</span>' +
              '<span class="meta-chip"><strong>' + totalDays.toLocaleString('zh-CN') + '</strong> 天有记录</span>' +
              '<span class="meta-chip"><strong>' + totalPlanDays.toLocaleString('zh-CN') + '</strong> 天有计划</span>' +
            '</div>' +
          '</div>' +
          '<div class="diary-head-actions">' +
            '<button type="button" class="btn diary-new-plan" data-action="new-plan">＋ 日计划</button>' +
            '<button type="button" class="btn btn-primary diary-new-note" data-action="new-note">＋ 写日记</button>' +
          '</div>' +
        '</header>' +
        '<div class="' + workspaceClass + '">' +
          notesPanel +
          planPanel +
        '</div>' +
        siteFooterMarkup() +
      '</div>';

    setPageTitle('学习日记 · Skills 硬技能体系');
  }

  function normalizeDiaryLink(raw) {
    var url = String(raw || '').trim();
    if (!url) return '';
    if (url.charAt(0) === '#') return url;
    if (/^(https?:|mailto:)/i.test(url)) return url;
    if (/^\/(?!\/)/.test(url)) return url;
    if (/^javascript:/i.test(url)) return null;
    if (/^(www\.)?[\w-]+(\.[\w-]+)+([/:?#].*)?$/i.test(url)) return 'https://' + url;
    return null;
  }

  function noteLinkRowMarkup(link) {
    var item = link || { label: '', url: '' };
    return '<div class="note-link-row">' +
      '<input type="text" class="note-link-label" aria-label="链接名称" placeholder="链接名称（可选）" value="' + escapeAttr(item.label || '') + '">' +
      '<input type="text" class="note-link-url" aria-label="链接地址" inputmode="url" placeholder="https://… 或 #/computer/section/5" value="' + escapeAttr(item.url || '') + '">' +
      '<button type="button" class="icon-btn note-link-remove" data-remove-note-link aria-label="删除此链接" title="删除此链接">' + ICON.close + '</button>' +
    '</div>';
  }

  function noteFileListMarkup(note) {
    var html = '';
    var existing = note && note.files ? note.files.filter(function (file) { return !noteRemovedFileIds.has(file.id); }) : [];
    existing.forEach(function (file) {
      html += '<div class="note-attachment">' +
        '<span class="note-attachment-name">' + escapeHtml(file.name) + '</span>' +
        '<span class="note-attachment-size">' + formatFileSize(file.size) + '</span>' +
        '<button type="button" class="note-attachment-remove" data-remove-existing-file="' + escapeAttr(file.id) + '" aria-label="移除已有附件">×</button>' +
      '</div>';
    });
    notePendingFiles.forEach(function (file, index) {
      html += '<div class="note-attachment">' +
        '<span class="note-attachment-name">' + escapeHtml(file.name) + '</span>' +
        '<span class="note-attachment-size">' + formatFileSize(file.size) + '</span>' +
        '<button type="button" class="note-attachment-remove" data-remove-pending-file="' + index + '" aria-label="移除待添加附件">×</button>' +
      '</div>';
    });
    return html || '<p class="note-file-empty">尚未添加附件</p>';
  }

  function currentEditingNote() {
    if (!noteEditingId) return null;
    return diaryNotes.find(function (note) {
      return note.id === noteEditingId;
    }) || null;
  }

  function renderNoteFileList() {
    var container = ui.noteModalPanel.querySelector('#noteFileList');
    if (!container) return;
    container.innerHTML = noteFileListMarkup(currentEditingNote());
  }

  function openNoteModal(note, defaults, trigger) {
    closeCheckinModal(false);
    closePlanModal(false);
    closeDrawer(false);
    closeMobileNav();

    state.noteLastFocused = trigger || document.activeElement;
    noteEditingId = note ? note.id : null;
    notePendingFiles = [];
    noteRemovedFileIds = new Set();

    var editing = Boolean(note);
    var dateValue = note ? note.date : (defaults && defaults.date) || dateKey(new Date());
    if (!parseDateStrict(dateValue)) dateValue = dateKey(new Date());
    var moduleValue = note ? moduleKey(note.domainId, note.sectionId) : (defaults && defaults.moduleKey) || '';
    var moduleInfo = parseModuleKey(moduleValue);
    if (!moduleInfo) moduleValue = '';
    var groupValue = note ? (note.groupId || '') : (defaults && defaults.groupId) || '';
    if (!moduleInfo || !groupValue || !moduleInfo.section.groups.some(function (group) { return group.id === groupValue; })) {
      groupValue = '';
    }
    var titleValue = note && note.title ? note.title : '';
    var contentValue = note && note.content ? note.content : '';
    var links = note && note.links && note.links.length ? note.links : [{ label: '', url: '' }];

    ui.noteModalPanel.dataset.saving = '';
    ui.noteModalPanel.innerHTML =
      '<form id="noteForm" class="note-form" novalidate>' +
        '<div class="checkin-head note-form-head">' +
          '<div class="checkin-head-main">' +
            '<span class="checkin-head-icon" aria-hidden="true">' + ICON.notebook + '</span>' +
            '<div>' +
              '<p class="eyebrow">DAYBOOK · 手记</p>' +
              '<h2 id="noteModalTitle">' + (editing ? '编辑日记' : '写日记') + '</h2>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="icon-btn" data-close-note aria-label="关闭日记">' + ICON.close + '</button>' +
        '</div>' +
        '<div class="note-form-row">' +
          '<label class="note-field"><span>日期 <em>*</em></span><input type="date" id="noteDate" value="' + escapeAttr(dateValue) + '"></label>' +
          '<label class="note-field"><span>所属模块 <em>*</em></span><select id="noteModule">' + moduleSelectOptions(moduleValue, false) + '</select></label>' +
        '</div>' +
        '<label class="note-field"><span>最小模块 <span class="note-field-optional">可选</span></span><select id="noteGroup"' + (moduleInfo ? '' : ' disabled') + '>' +
          groupSelectOptions(moduleValue, groupValue, moduleInfo ? '选择最小模块（可选）' : '请先选择所属模块') +
        '</select></label>' +
        '<label class="note-field"><span>标题</span><input type="text" id="noteTitle" maxlength="120" autocomplete="off" placeholder="可选，给这一页起个名字" value="' + escapeAttr(titleValue) + '"></label>' +
        '<label class="note-field"><span>内容</span><textarea id="noteContent" rows="7" placeholder="把今天的理解、疑问或顿悟，慢慢写下来…">' + escapeHtml(contentValue) + '</textarea></label>' +
        '<div class="note-field">' +
          '<div class="note-field-head"><span>关联链接</span><button type="button" class="btn btn-small" data-action="add-note-link">＋ 添加链接</button></div>' +
          '<div id="noteLinks" class="note-link-rows">' + links.map(noteLinkRowMarkup).join('') + '</div>' +
        '</div>' +
        '<div class="note-field">' +
          '<div class="note-field-head"><span>附件</span><label class="btn btn-small note-file-picker">＋ 添加文件<input type="file" id="noteFiles" multiple></label></div>' +
          '<div id="noteFileList" class="note-file-list">' + noteFileListMarkup(note) + '</div>' +
          '<p class="note-field-hint">单个文件不超过 50 MB；开启 GitHub 同步后附件会一起同步（音乐音频不同步）。删掉日记时，附件一并移除。</p>' +
        '</div>' +
        '<div class="note-form-actions">' +
          '<button type="button" class="btn" data-close-note>取消</button>' +
          '<button type="submit" class="btn btn-primary" data-note-save>' + (editing ? '保存修改' : '保存日记') + '</button>' +
        '</div>' +
      '</form>';

    ui.noteModal.classList.add('is-open');
    ui.noteModal.setAttribute('aria-hidden', 'false');
    syncModalBodyLock();
    ui.noteModalPanel.scrollTop = 0;

    var titleInput = ui.noteModalPanel.querySelector('#noteTitle');
    if (titleInput) {
      try {
        titleInput.focus({ preventScroll: true });
      } catch (error) {
        titleInput.focus();
      }
    }
  }

  function openNewNote(date, trigger) {
    var useDate = date || state.diaryFilters.date || dateKey(new Date());
    var moduleFilter = state.diaryFilters.module !== 'all' ? state.diaryFilters.module : '';
    var groupFilter = moduleFilter ? (state.diaryFilters.group || '') : '';
    openNoteModal(null, { date: useDate, moduleKey: moduleFilter, groupId: groupFilter }, trigger);
  }

  function openEditNote(id, trigger) {
    var note = diaryNotes.find(function (item) { return item.id === id; });
    if (!note) {
      showToast('找不到这篇日记');
      return;
    }
    openNoteModal(note, null, trigger);
  }

  function closeNoteModal(restoreFocus) {
    if (!ui.noteModal.classList.contains('is-open')) return;
    ui.noteModal.classList.remove('is-open');
    ui.noteModal.setAttribute('aria-hidden', 'true');
    syncModalBodyLock();
    noteEditingId = null;
    notePendingFiles = [];
    noteRemovedFileIds = new Set();
    ui.noteModalPanel.dataset.saving = '';
    ui.noteModalPanel.innerHTML = '';

    if (restoreFocus !== false && state.noteLastFocused && document.contains(state.noteLastFocused) && typeof state.noteLastFocused.focus === 'function') {
      try {
        state.noteLastFocused.focus({ preventScroll: true });
      } catch (error) {
        state.noteLastFocused.focus();
      }
    }
    state.noteLastFocused = null;
  }

  function isNoteModalOpen() {
    return ui.noteModal.classList.contains('is-open');
  }

  function trapNoteFocus(event) {
    if (!isNoteModalOpen()) return;
    trapFocusIn(event, ui.noteModal);
  }

  function isPlanModalOpen() {
    return Boolean(ui.planModal && ui.planModal.classList.contains('is-open'));
  }

  function trapPlanFocus(event) {
    if (!isPlanModalOpen()) return;
    trapFocusIn(event, ui.planModal);
  }

  function openPlanModal(trigger) {
    closeNoteModal(false);
    closeCheckinModal(false);
    closeDrawer(false);
    closeMobileNav();

    state.planLastFocused = trigger || document.activeElement;
    var dateValue = currentPlanDate();
    ui.planPanel.innerHTML =
      '<form id="planModalForm" class="note-form plan-modal-form" novalidate>' +
        '<div class="checkin-head note-form-head">' +
          '<div class="checkin-head-main">' +
            '<span class="checkin-head-icon" aria-hidden="true">' + ICON.calendar + '</span>' +
            '<div>' +
              '<p class="eyebrow">DAYBOOK · 计划</p>' +
              '<h2 id="planModalTitle">写日计划</h2>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="icon-btn" data-close-plan aria-label="关闭日计划">' + ICON.close + '</button>' +
        '</div>' +
        '<div class="plan-modal-time-row">' +
          '<label class="note-field plan-modal-date-field"><span>日期 <em>*</em></span><input type="date" id="planModalDate" value="' + escapeAttr(dateValue) + '"></label>' +
          '<label class="note-field"><span>开始 <span class="note-field-optional">可选</span></span><input type="time" id="planModalStart"></label>' +
          '<label class="note-field"><span>结束 <span class="note-field-optional">可选</span></span><input type="time" id="planModalEnd"></label>' +
        '</div>' +
        '<label class="note-field"><span>计划内容 <em>*</em></span><input type="text" id="planModalTitleInput" maxlength="120" autocomplete="off" placeholder="例如：复习第三章、完成习题"></label>' +
        '<p class="note-field-hint plan-modal-hint">时间段可以留空；全部计划完成后会自动打卡。</p>' +
        '<div class="note-form-actions">' +
          '<button type="button" class="btn" data-close-plan>取消</button>' +
          '<button type="submit" class="btn btn-primary">保存日计划</button>' +
        '</div>' +
      '</form>';

    ui.planModal.classList.add('is-open');
    ui.planModal.setAttribute('aria-hidden', 'false');
    syncModalBodyLock();
    ui.planPanel.scrollTop = 0;

    var titleInput = ui.planPanel.querySelector('#planModalTitleInput');
    if (titleInput) {
      try {
        titleInput.focus({ preventScroll: true });
      } catch (error) {
        titleInput.focus();
      }
    }
  }

  function closePlanModal(restoreFocus) {
    if (!ui.planModal || !ui.planModal.classList.contains('is-open')) return;
    ui.planModal.classList.remove('is-open');
    ui.planModal.setAttribute('aria-hidden', 'true');
    syncModalBodyLock();
    ui.planPanel.innerHTML = '';

    if (restoreFocus !== false && state.planLastFocused && document.contains(state.planLastFocused) && typeof state.planLastFocused.focus === 'function') {
      try {
        state.planLastFocused.focus({ preventScroll: true });
      } catch (error) {
        state.planLastFocused.focus();
      }
    }
    state.planLastFocused = null;
  }

  function onPlanModalClick(event) {
    if (event.target === ui.planModal || event.target.closest('[data-close-plan]')) {
      event.preventDefault();
      closePlanModal(true);
    }
  }

  function onPlanModalSubmit(event) {
    if (event.target.id !== 'planModalForm') return;
    event.preventDefault();

    var dateInput = ui.planPanel.querySelector('#planModalDate');
    var titleInput = ui.planPanel.querySelector('#planModalTitleInput');
    var startInput = ui.planPanel.querySelector('#planModalStart');
    var endInput = ui.planPanel.querySelector('#planModalEnd');
    var date = dateInput ? dateInput.value : '';
    var title = titleInput ? titleInput.value.trim() : '';
    var start = startInput ? startInput.value : '';
    var end = endInput ? endInput.value : '';

    if (!parseDateStrict(date)) {
      showToast('请选择有效的日期');
      if (dateInput) dateInput.focus();
      return;
    }
    if (!title) {
      showToast('请填写日计划内容');
      if (titleInput) titleInput.focus();
      return;
    }
    if (start && !end) {
      showToast('请同时填写结束时间，或都留空');
      return;
    }
    if (!start && end) {
      showToast('请同时填写开始时间，或都留空');
      return;
    }
    if (start && end && end <= start) {
      showToast('结束时间需要晚于开始时间');
      return;
    }

    var entry = dailyPlans[date];
    if (!entry) {
      entry = { blocks: [], updatedAt: Date.now() };
      dailyPlans[date] = entry;
    }
    entry.blocks.push({
      id: makeId('plan'),
      title: title,
      start: start,
      end: end,
      done: false,
      createdAt: Date.now()
    });
    entry.updatedAt = Date.now();
    sortPlanBlocks(entry.blocks);
    state.planDate = date;
    state.planEditingId = null;
    diaryLayout.planCollapsed = false;
    saveDailyPlans();
    saveDiaryLayout();
    reconcilePlanCheckins();
    closePlanModal(false);
    if (state.route.name === 'diary') renderDiary();
    showToast('日计划已添加');
  }

  function addPendingFiles(files) {
    Array.prototype.forEach.call(files || [], function (file) {
      if (!file) return;
      if (file.size > NOTE_MAX_FILE_SIZE) {
        showToast('文件「' + file.name + '」超过 50 MB，未添加');
        return;
      }
      notePendingFiles.push(file);
    });
    renderNoteFileList();
  }

  function collectNoteLinks() {
    var rows = ui.noteModalPanel.querySelectorAll('#noteLinks .note-link-row');
    var links = [];
    var error = '';
    rows.forEach(function (row) {
      var label = row.querySelector('.note-link-label').value.trim();
      var rawUrl = row.querySelector('.note-link-url').value.trim();
      if (!rawUrl) {
        if (label) error = '请填写链接地址，或删除只有名称的链接行';
        return;
      }
      var url = normalizeDiaryLink(rawUrl);
      if (!url) {
        error = '链接地址格式不正确：' + rawUrl;
        return;
      }
      links.push({ id: makeId('link'), label: label || rawUrl, url: url });
    });
    return { links: links, error: error };
  }

  function onNoteModalClick(event) {
    if (event.target === ui.noteModal) {
      closeNoteModal(true);
      return;
    }
    if (event.target.closest('[data-close-note]')) {
      closeNoteModal(true);
      return;
    }
    if (event.target.closest('[data-action="add-note-link"]')) {
      var container = ui.noteModalPanel.querySelector('#noteLinks');
      if (container) {
        container.insertAdjacentHTML('beforeend', noteLinkRowMarkup(null));
        var rows = container.querySelectorAll('.note-link-row');
        var last = rows[rows.length - 1];
        if (last) {
          var labelInput = last.querySelector('.note-link-label');
          if (labelInput) labelInput.focus();
        }
      }
      return;
    }
    var removeLink = event.target.closest('[data-remove-note-link]');
    if (removeLink) {
      var row = removeLink.closest('.note-link-row');
      if (row) row.remove();
      return;
    }
    var removeExisting = event.target.closest('[data-remove-existing-file]');
    if (removeExisting) {
      noteRemovedFileIds.add(removeExisting.getAttribute('data-remove-existing-file'));
      renderNoteFileList();
      return;
    }
    var removePending = event.target.closest('[data-remove-pending-file]');
    if (removePending) {
      var index = parseInt(removePending.getAttribute('data-remove-pending-file'), 10);
      if (!isNaN(index)) {
        notePendingFiles.splice(index, 1);
        renderNoteFileList();
      }
    }
  }

  function onNoteModalChange(event) {
    if (event.target && event.target.id === 'noteModule') {
      refreshNoteGroupSelect();
      return;
    }
    if (event.target && event.target.id === 'noteFiles') {
      addPendingFiles(event.target.files);
      event.target.value = '';
    }
  }

  function onNoteFormSubmit(event) {
    event.preventDefault();
    if (ui.noteModalPanel.dataset.saving === '1') return;

    var dateInput = ui.noteModalPanel.querySelector('#noteDate');
    var moduleInput = ui.noteModalPanel.querySelector('#noteModule');
    var groupInput = ui.noteModalPanel.querySelector('#noteGroup');
    var titleInput = ui.noteModalPanel.querySelector('#noteTitle');
    var contentInput = ui.noteModalPanel.querySelector('#noteContent');
    if (!dateInput || !moduleInput || !titleInput || !contentInput) return;

    var dateValue = dateInput.value;
    if (!parseDateStrict(dateValue)) {
      showToast('请选择有效的日期');
      return;
    }

    var parsedModule = parseModuleKey(moduleInput.value);
    if (!parsedModule) {
      showToast('请选择所属模块');
      return;
    }

    var groupId = groupInput ? groupInput.value : '';
    if (groupId && !parsedModule.section.groups.some(function (group) { return group.id === groupId; })) {
      showToast('请选择有效的最小模块');
      return;
    }

    var title = titleInput.value.trim();
    var content = contentInput.value.trim();
    var linkResult = collectNoteLinks();
    if (linkResult.error) {
      showToast(linkResult.error);
      return;
    }

    var editingNote = currentEditingNote();
    var existingFiles = editingNote && editingNote.files
      ? editingNote.files.filter(function (file) { return !noteRemovedFileIds.has(file.id); })
      : [];

    if (!title && !content && !linkResult.links.length && !existingFiles.length && !notePendingFiles.length) {
      showToast('请至少填写标题、内容、链接或附件');
      return;
    }

    var noteId = editingNote ? editingNote.id : makeId('note');
    var newFileRecords = notePendingFiles.map(function (file) {
      var fileId = makeId('file');
      return {
        id: fileId,
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        blob: file,
        noteId: noteId
      };
    });
    var note = {
      id: noteId,
      date: dateValue,
      domainId: parsedModule.domainId,
      sectionId: parsedModule.sectionId,
      groupId: groupId,
      title: title,
      content: content,
      links: linkResult.links,
      files: existingFiles.concat(newFileRecords.map(function (record) {
        return { id: record.id, name: record.name, size: record.size, type: record.type };
      })),
      createdAt: editingNote ? editingNote.createdAt : Date.now(),
      updatedAt: Date.now(),
      pinned: editingNote ? editingNote.pinned === true : false
    };

    var saveButton = ui.noteModalPanel.querySelector('[data-note-save]');
    if (saveButton) saveButton.disabled = true;
    ui.noteModalPanel.dataset.saving = '1';

    idbSaveNote(note, newFileRecords, Array.from(noteRemovedFileIds)).then(function () {
      closeNoteModal(false);
      if (editingNote) {
        diaryNotes = diaryNotes.map(function (item) {
          return item.id === note.id ? note : item;
        });
      } else {
        diaryNotes.push(note);
      }
      sortDiaryNotes();
      updateDiaryCountsUI();
      if (state.route.name === 'diary') {
        if (!noteMatchesDiaryFilters(note)) {
          state.diaryFilters = { date: '', module: 'all', group: '' };
        }
        renderDiary();
      }
      showToast(editingNote ? '日记已更新' : '日记已保存');
    }).catch(function (error) {
      if (saveButton) saveButton.disabled = false;
      ui.noteModalPanel.dataset.saving = '';
      showToast('保存日记失败：' + (error && error.message ? error.message : '未知错误'));
    });
  }

  function toggleDiaryNotePin(id) {
    var note = diaryNotes.find(function (item) { return item.id === id; });
    if (!note) return;
    var nextPinned = !note.pinned;
    var updated = Object.assign({}, note, {
      pinned: nextPinned,
      updatedAt: Date.now()
    });
    idbSaveNote(updated, [], []).then(function () {
      note.pinned = nextPinned;
      note.updatedAt = updated.updatedAt;
      sortDiaryNotes();
      if (state.route.name === 'diary') renderDiary();
      showToast(nextPinned ? '日记已置顶' : '已取消置顶');
    }).catch(function (error) {
      showToast('置顶失败：' + (error && error.message ? error.message : '未知错误'));
    });
  }

  function currentPlanDate() {
    var date = parseDateStrict(state.planDate) ? state.planDate : dateKey(new Date());
    state.planDate = date;
    return date;
  }

  function toggleDiaryPanel(panel) {
    if (panel === 'notes') {
      diaryLayout.notesCollapsed = !diaryLayout.notesCollapsed;
    } else if (panel === 'plan') {
      diaryLayout.planCollapsed = !diaryLayout.planCollapsed;
    } else {
      return;
    }
    saveDiaryLayout();
    if (state.route.name === 'diary') renderDiary();
  }

  function setDiaryPlanDate(value) {
    if (!parseDateStrict(value)) return;
    state.planDate = value;
    state.planEditingId = null;
    saveDiaryLayout();
    if (state.route.name === 'diary') renderDiary();
  }

  function beginPlanBlockEdit(id) {
    var date = currentPlanDate();
    var entry = dailyPlans[date];
    if (!entry || !entry.blocks.some(function (block) { return block.id === id; })) return;
    state.planEditingId = id;
    if (state.route.name === 'diary') {
      renderDiary();
      window.requestAnimationFrame(function () {
        var input = ui.main.querySelector('[data-plan-form] [data-plan-field="title"]');
        if (input) {
          input.focus();
          input.select();
        }
      });
    }
  }

  function cancelPlanBlockEdit() {
    state.planEditingId = null;
    if (state.route.name === 'diary') renderDiary();
  }

  function submitPlanForm(form) {
    if (!form) return;
    var date = currentPlanDate();
    var titleInput = form.querySelector('[data-plan-field="title"]');
    var startInput = form.querySelector('[data-plan-field="start"]');
    var endInput = form.querySelector('[data-plan-field="end"]');
    var title = titleInput ? titleInput.value.trim() : '';
    var start = startInput ? startInput.value : '';
    var end = endInput ? endInput.value : '';

    if (!title) {
      showToast('请填写日计划内容');
      if (titleInput) titleInput.focus();
      return;
    }
    if (start && !end) {
      showToast('请同时填写结束时间，或都留空');
      return;
    }
    if (!start && end) {
      showToast('请同时填写开始时间，或都留空');
      return;
    }
    if (start && end && end <= start) {
      showToast('结束时间需要晚于开始时间');
      return;
    }

    var entry = dailyPlans[date];
    var editingId = state.planEditingId;
    var editingBlock = null;
    if (entry && editingId) {
      editingBlock = entry.blocks.find(function (block) { return block.id === editingId; }) || null;
    }

    if (!entry) {
      entry = { blocks: [], updatedAt: Date.now() };
      dailyPlans[date] = entry;
    }

    if (editingBlock) {
      editingBlock.title = title;
      editingBlock.start = start;
      editingBlock.end = end;
    } else {
      entry.blocks.push({
        id: makeId('plan'),
        title: title,
        start: start,
        end: end,
        done: false,
        createdAt: Date.now()
      });
    }

    entry.updatedAt = Date.now();
    sortPlanBlocks(entry.blocks);
    state.planEditingId = null;
    saveDailyPlans();
    reconcilePlanCheckins();
    if (state.route.name === 'diary') renderDiary();
    showToast(editingBlock ? '日计划已更新' : '日计划已添加');
  }

  function togglePlanBlock(id) {
    var date = currentPlanDate();
    var entry = dailyPlans[date];
    if (!entry) return;
    var block = entry.blocks.find(function (item) { return item.id === id; });
    if (!block) return;

    var wasChecked = checkins.indexOf(date) !== -1;
    block.done = !block.done;
    entry.updatedAt = Date.now();
    saveDailyPlans();
    reconcilePlanCheckins();

    var today = dateKey(new Date());
    var complete = isDailyPlanComplete(date);
    var nowChecked = checkins.indexOf(date) !== -1;
    if (date <= today && complete && !wasChecked && nowChecked) {
      showToast(date === today ? '日计划全部完成，已自动打卡' : '日计划全部完成，已自动补打卡');
    } else if (date === today && !complete && wasChecked && nowChecked) {
      showToast('今日计划尚未全部完成，今晚 00:00 将取消打卡');
    } else if (date < today && wasChecked && !nowChecked) {
      showToast('日计划未全部完成，已取消当日打卡');
    }

    if (state.route.name === 'diary') renderDiary();
  }

  function deletePlanBlock(id) {
    var date = currentPlanDate();
    var entry = dailyPlans[date];
    if (!entry) return;
    var block = entry.blocks.find(function (item) { return item.id === id; });
    if (!block) return;
    if (!window.confirm('确定删除这条日计划吗？')) return;

    entry.blocks = entry.blocks.filter(function (item) { return item.id !== id; });
    entry.updatedAt = Date.now();
    if (!entry.blocks.length) {
      delete dailyPlans[date];
    } else {
      sortPlanBlocks(entry.blocks);
    }
    if (state.planEditingId === id) state.planEditingId = null;
    saveDailyPlans();
    reconcilePlanCheckins();
    if (state.route.name === 'diary') renderDiary();
    showToast('日计划已删除');
  }

  function deleteDiaryNoteById(id) {
    var note = diaryNotes.find(function (item) { return item.id === id; });
    if (!note) return;
    if (!window.confirm('确定删除这篇日记吗？关联附件也会被删除，此操作不可恢复。')) return;

    idbDeleteNote(note).then(function () {
      diaryNotes = diaryNotes.filter(function (item) { return item.id !== note.id; });
      updateDiaryCountsUI();
      if (state.route.name === 'diary') renderDiary();
      showToast('日记已删除');
    }).catch(function (error) {
      showToast('删除失败：' + (error && error.message ? error.message : '未知错误'));
    });
  }

  function downloadDiaryFile(fileId) {
    idbGetRecord('files', fileId).then(function (record) {
      if (!record || !record.blob) {
        showToast('附件不存在或已被删除');
        return;
      }
      var url = URL.createObjectURL(record.blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = record.name || '附件';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1500);
    }).catch(function () {
      showToast('读取附件失败');
    });
  }

  /* ---------- 侧栏 ---------- */

  function updateNavChrome() {
    var active = ui.sidebarNav.querySelector('.nav-link.is-active');
    if (!active || window.innerWidth <= 980) return;
    var activeRect = active.getBoundingClientRect();
    var sidebarRect = ui.sidebar.getBoundingClientRect();
    var padding = 70;
    if (activeRect.top < sidebarRect.top + padding) {
      ui.sidebar.scrollTop -= (sidebarRect.top + padding - activeRect.top);
    } else if (activeRect.bottom > sidebarRect.bottom - padding) {
      ui.sidebar.scrollTop += (activeRect.bottom - (sidebarRect.bottom - padding));
    }
  }

  function studyNavMarkup() {
    var counts = progressStats('all');
    return '<section class="nav-study" aria-label="学习记录">' +
      '<div class="nav-label">学习记录</div>' +
      '<a class="nav-link nav-study-link" href="#/learning" data-nav-kind="status" data-nav-status="learning">' +
        '<span class="nav-status-dot tri-dot-learning" aria-hidden="true"></span>' +
        '<span class="nav-title">在学目录</span>' +
        '<span class="nav-count" data-status-count="learning">' + counts.learning.toLocaleString('zh-CN') + '</span>' +
      '</a>' +
      '<a class="nav-link nav-study-link" href="#/done" data-nav-kind="status" data-nav-status="done">' +
        '<span class="nav-status-dot tri-dot-done" aria-hidden="true"></span>' +
        '<span class="nav-title">已学目录</span>' +
        '<span class="nav-count" data-status-count="done">' + counts.done.toLocaleString('zh-CN') + '</span>' +
      '</a>' +
      '<a class="nav-link nav-study-link" href="#/pushes" data-nav-kind="pushes">' +
        '<span class="nav-status-dot tri-dot-push" aria-hidden="true"></span>' +
        '<span class="nav-title">推送记录</span>' +
        '<span class="nav-count" data-push-history-count>' + pushHistory.length.toLocaleString('zh-CN') + '</span>' +
      '</a>' +
      '<a class="nav-link nav-study-link" href="#/diary" data-nav-kind="diary">' +
        '<span class="nav-status-dot tri-dot-note" aria-hidden="true"></span>' +
        '<span class="nav-title">学习日记</span>' +
        '<span class="nav-count" data-diary-count>' + diaryCountLabel() + '</span>' +
      '</a>' +
      '<button type="button" class="nav-link nav-study-link nav-sync-link" data-action="open-sync">' +
        '<span class="nav-status-dot nav-sync-dot" aria-hidden="true"></span>' +
        '<span class="nav-title">GitHub 同步</span>' +
        '<span class="nav-count" data-sync-short>' + escapeHtml(syncShortLabel()) + '</span>' +
      '</button>' +
    '</section>';
  }

  function buildSidebar() {
    ui.sidebarNav.innerHTML = studyNavMarkup() + DATA.map(function (domain) {
      var stats = domainStats.get(domain.id);
      var sections = domain.sections.map(function (section, index) {
        return '<a class="nav-link" href="#/' + domain.id + '/section/' + section.id + '" data-nav-kind="section" data-nav-domain="' + domain.id + '" data-nav-section="' + section.id + '">' +
          '<span class="nav-num">' + pad2(section.num || index + 1) + '</span>' +
          '<span class="nav-title">' + escapeHtml(section.title) + '</span>' +
          '</a>';
      }).join('');

      var tables = domain.tables.map(function (table) {
        return '<a class="nav-link" href="#/' + domain.id + '/tables/' + table.id + '" data-nav-kind="table" data-nav-domain="' + domain.id + '" data-nav-table="' + table.id + '">' +
          '<span class="nav-num">' + escapeHtml(table.id) + '</span>' +
          '<span class="nav-title">' + escapeHtml(table.title) + '</span>' +
          '</a>';
      }).join('');

      return '<section class="nav-domain domain-' + domain.id + '" aria-label="' + escapeAttr(domain.title) + '">' +
        '<a class="nav-domain-head" href="#/' + domain.id + '" data-nav-kind="domain" data-nav-domain="' + domain.id + '">' +
          '<span class="domain-mark" aria-hidden="true">' + domainMark(domain) + '</span>' +
          '<span class="nav-domain-copy">' +
            '<span class="nav-domain-title">' + escapeHtml(shortTitle(domain)) + '</span>' +
            '<span class="nav-domain-meta">' + stats.modules + ' 模块 · ' + stats.uniqueItems.toLocaleString('zh-CN') + ' 条目</span>' +
          '</span>' +
        '</a>' +
        progressMarkup(domain.id, 'compact') +
        '<div class="nav-label">模块</div>' +
        '<a class="nav-link nav-link-overview" href="#/' + domain.id + '" data-nav-kind="domain" data-nav-domain="' + domain.id + '">' +
          '<span class="nav-num">◎</span><span class="nav-title">领域总览</span>' +
        '</a>' +
        sections +
        '<details class="nav-tables" data-nav-tables="' + domain.id + '">' +
          '<summary><span>分类总表</span><span class="nav-details-count">' + domain.tables.length + '</span></summary>' +
          '<div class="nav-table-links">' +
            '<a class="nav-link nav-link-overview" href="#/' + domain.id + '/tables" data-nav-kind="tables" data-nav-domain="' + domain.id + '">' +
              '<span class="nav-num">≡</span><span class="nav-title">全部总表</span>' +
            '</a>' +
            tables +
          '</div>' +
        '</details>' +
      '</section>';
    }).join('');
  }

  function clearNavActive() {
    ui.sidebarNav.querySelectorAll('.is-active').forEach(function (element) {
      element.classList.remove('is-active');
      element.removeAttribute('aria-current');
    });
  }

  function markNavLink(element) {
    if (!element) return;
    element.classList.add('is-active');
    if (element.classList.contains('nav-link')) element.setAttribute('aria-current', 'page');
  }

  function updateNavActive(route) {
    clearNavActive();

    if (route.name === 'status') {
      markNavLink(ui.sidebarNav.querySelector('[data-nav-kind="status"][data-nav-status="' + route.status + '"]'));
      return;
    }

    if (route.name === 'diary') {
      markNavLink(ui.sidebarNav.querySelector('[data-nav-kind="diary"]'));
      return;
    }

    if (route.name === 'pushes') {
      markNavLink(ui.sidebarNav.querySelector('[data-nav-kind="pushes"]'));
      return;
    }

    if (route.name === 'domain') {
      ui.sidebarNav.querySelectorAll('[data-nav-kind="domain"][data-nav-domain="' + route.domain.id + '"]').forEach(markNavLink);
      return;
    }

    if (route.name === 'section') {
      markNavLink(ui.sidebarNav.querySelector('[data-nav-kind="section"][data-nav-domain="' + route.domain.id + '"][data-nav-section="' + route.section.id + '"]'));
      return;
    }

    if (route.name === 'tables' || route.name === 'table') {
      var details = ui.sidebarNav.querySelector('[data-nav-tables="' + route.domain.id + '"]');
      if (details) details.open = true;
      if (details) {
        var summary = details.querySelector('summary');
        if (summary) summary.classList.add('is-active');
      }
      if (route.name === 'table') {
        markNavLink(ui.sidebarNav.querySelector('[data-nav-kind="table"][data-nav-domain="' + route.domain.id + '"][data-nav-table="' + route.table.id + '"]'));
      } else {
        markNavLink(ui.sidebarNav.querySelector('[data-nav-kind="tables"][data-nav-domain="' + route.domain.id + '"]'));
      }
    }
  }

  /* ---------- 抽屉 ---------- */

  function isDrawerOpen() {
    return ui.drawer.classList.contains('is-open');
  }

  function closeDrawer(restoreFocus) {
    var wasOpen = isDrawerOpen();
    ui.drawer.classList.remove('is-open');
    ui.drawer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('drawer-open');
    if (wasOpen) {
      state.drawerKey = null;
      if (restoreFocus !== false && state.lastFocused && document.contains(state.lastFocused) && typeof state.lastFocused.focus === 'function') {
        try {
          state.lastFocused.focus({ preventScroll: true });
        } catch (error) {
          state.lastFocused.focus();
        }
      }
      state.lastFocused = null;
    }
  }

  function occurrencePath(occurrence) {
    var domainName = shortTitle(occurrence.domain);
    if (occurrence.kind === 'module') {
      return domainName + ' › ' + occurrence.section.title + ' › ' + occurrence.group.title + (occurrence.block.label ? ' › ' + occurrence.block.label : '');
    }
    return domainName + ' › 分类总表 ' + occurrence.table.id + ' · ' + occurrence.table.title + ' › ' + occurrence.row.category;
  }

  function miniMarkMarkup(domainId) {
    return '<span class="mini-mark domain-' + domainId + '" aria-hidden="true">' + (MARKS[domainId] || 'SK') + '</span>';
  }

  function statusPickerMarkup(key) {
    var current = getStatus(key);
    return '<div class="status-picker" role="group" aria-label="学习状态">' + STATUS_ORDER.map(function (status) {
      var active = status === current;
      return '<button type="button" class="status-option' + (active ? ' is-active' : '') + '" data-set-status="' + status + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<i class="status-option-dot tri-dot-' + status + '" aria-hidden="true"></i>' + STATUS_LABELS[status] +
      '</button>';
    }).join('') + '</div>';
  }

  function openItemDrawer(itemName, trigger) {
    var key = normalizeKey(itemName);
    var record = itemIndex.get(key);
    if (!record) return;

    closeNoteModal(false);
    closeCheckinModal(false);
    state.lastFocused = trigger || document.activeElement;
    state.drawerKey = key;
    var domainIds = [];
    record.occurrences.forEach(function (occurrence) {
      if (domainIds.indexOf(occurrence.domain.id) === -1) domainIds.push(occurrence.domain.id);
    });

    var domainChips = domainIds.map(function (id) {
      var domain = domainsById.get(id);
      return '<span class="domain-chip domain-' + id + '">' + miniMarkMarkup(id) + '<span>' + escapeHtml(shortTitle(domain)) + '</span></span>';
    }).join('');

    var occurrences = record.occurrences.map(function (occurrence) {
      return '<a class="occurrence domain-' + occurrence.domain.id + '" href="' + escapeAttr(occurrence.href) + '">' +
        '<span class="occurrence-path">' + escapeHtml(occurrencePath(occurrence)) + '</span>' +
        '<span class="occurrence-sub"><span>' + (occurrence.kind === 'module' ? '模块树' : '分类总表') + '</span><span>点击定位 →</span></span>' +
        '</a>';
    }).join('');

    ui.drawerInner.innerHTML =
      '<div class="drawer-header">' +
        '<div>' +
          '<p class="drawer-label">ITEM · ' + record.occurrences.length + ' 处出现</p>' +
          '<h2 class="drawer-title" id="drawerTitle">' + escapeHtml(record.name) + '</h2>' +
        '</div>' +
        '<button class="icon-btn drawer-close" type="button" data-close-drawer aria-label="关闭详情">' + ICON.close + '</button>' +
      '</div>' +
      '<div class="drawer-body">' +
        '<div class="drawer-meta">' + domainChips + '</div>' +
        '<div class="drawer-status">' +
          '<div class="drawer-status-label">学习状态</div>' +
          statusPickerMarkup(key) +
        '</div>' +
        '<div class="drawer-actions">' +
          '<button type="button" class="btn" data-copy-item="' + escapeAttr(record.name) + '">' + ICON.copy + ' 复制名称</button>' +
        '</div>' +
        '<p class="drawer-hint">点击下方位置可跳转到对应模块或分类总表。学习状态按条目名称跨领域共享，并保存在本机浏览器；未手动标注时显示“未学习”。</p>' +
        '<div class="drawer-section-head"><span>出现位置</span><span>' + record.occurrences.length + '</span></div>' +
        '<div class="occurrence-list">' + occurrences + '</div>' +
      '</div>';

    document.body.classList.add('drawer-open');
    ui.drawer.classList.add('is-open');
    ui.drawer.setAttribute('aria-hidden', 'false');

    var closeButton = ui.drawer.querySelector('[data-close-drawer]');
    if (closeButton) {
      try {
        closeButton.focus({ preventScroll: true });
      } catch (error) {
        closeButton.focus();
      }
    }
  }

  function trapFocusIn(event, container) {
    if (event.key !== 'Tab') return;
    var focusables = Array.prototype.slice.call(container.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (element) {
      return element.offsetParent !== null;
    });
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (focusables.indexOf(document.activeElement) === -1) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function trapDrawerFocus(event) {
    if (!isDrawerOpen()) return;
    trapFocusIn(event, ui.drawer);
  }

  function trapCheckinFocus(event) {
    if (!isCheckinOpen()) return;
    trapFocusIn(event, ui.checkinModal);
  }

  /* ---------- 提示 ---------- */

  function showToast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add('is-show');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () {
      ui.toast.classList.remove('is-show');
    }, 2200);
  }

  function copyItemName(text) {
    function fallbackCopy() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand('copy');
      area.remove();
      if (!ok) throw new Error('copy failed');
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('条目名称已复制');
      }).catch(function () {
        try {
          fallbackCopy();
          showToast('条目名称已复制');
        } catch (error) {
          showToast('复制失败，请手动选择文字复制');
        }
      });
      return;
    }

    try {
      fallbackCopy();
      showToast('条目名称已复制');
    } catch (error) {
      showToast('复制失败，请手动选择文字复制');
    }
  }

  /* ---------- 主题 ---------- */

  function updateThemeButton() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var label = dark ? '切换到浅色模式' : '切换到深色模式';
    ui.themeToggle.setAttribute('aria-label', label);
    ui.themeToggle.setAttribute('title', label);
  }

  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (error) {
      /* ignore */
    }
    updateThemeButton();
  }

  /* ---------- 移动端导航 ---------- */

  function scrollMobileNavToActive() {
    var active = ui.sidebarNav.querySelector('.nav-link.is-active');
    if (!active) {
      ui.sidebar.scrollTop = 0;
      return;
    }
    var sidebarRect = ui.sidebar.getBoundingClientRect();
    var activeRect = active.getBoundingClientRect();
    ui.sidebar.scrollTop += activeRect.top - sidebarRect.top - Math.min(160, ui.sidebar.clientHeight * 0.25);
  }

  function openMobileNav() {
    document.body.classList.add('nav-open');
    ui.sidebar.classList.add('is-open');
    ui.menuToggle.setAttribute('aria-expanded', 'true');
    ui.menuToggle.setAttribute('aria-label', '关闭导航');
    window.requestAnimationFrame(scrollMobileNavToActive);
  }

  function closeMobileNav() {
    if (!document.body.classList.contains('nav-open')) return;
    document.body.classList.remove('nav-open');
    ui.sidebar.classList.remove('is-open');
    ui.menuToggle.setAttribute('aria-expanded', 'false');
    ui.menuToggle.setAttribute('aria-label', '打开导航');
  }

  function toggleMobileNav() {
    if (document.body.classList.contains('nav-open')) closeMobileNav();
    else openMobileNav();
  }

  /* ---------- 标记与通用片段 ---------- */

  function chipMarkup(item) {
    var key = normalizeKey(item);
    var status = getStatus(key);
    var stateClass = status === 'learning' ? ' is-learning' : status === 'done' ? ' is-done' : '';
    var statusText = status === 'todo' ? '' : '，' + STATUS_LABELS[status];
    return '<button type="button" class="chip' + stateClass + '" data-item="' + escapeAttr(item) + '" data-status="' + status + '" aria-label="' + escapeAttr(item + statusText + '，查看详情') + '" title="' + escapeAttr(STATUS_LABELS[status] + ' · 查看详情') + '">' + escapeHtml(item) + '</button>';
  }

  function syncButtonLabel() {
    if (window.SkillsSync && typeof window.SkillsSync.getLabel === 'function') {
      return window.SkillsSync.getLabel();
    }
    return 'GitHub 同步';
  }

  function syncShortLabel() {
    if (window.SkillsSync && typeof window.SkillsSync.getShortLabel === 'function') {
      return window.SkillsSync.getShortLabel();
    }
    return '未连接';
  }

  function siteFooterMarkup() {
    var links = DATA.map(function (domain) {
      return '<a href="' + escapeAttr(encodeURI(domain.source)) + '" target="_blank" rel="noopener">' + escapeHtml(domain.name) + '源文档</a>';
    }).join('');
    return '<footer class="site-footer">' +
      '<div class="footer-copy">Skills 硬技能体系 · 2026 统一版 · 学习状态与打卡记录默认保存在本机浏览器，可同步到 GitHub</div>' +
      '<div class="footer-actions">' + links +
        '<button type="button" class="link-btn" data-action="open-sync" data-sync-label>' + escapeHtml(syncButtonLabel()) + '</button>' +
        '<button type="button" class="link-btn" data-action="export-backup">备份学习数据</button>' +
        '<button type="button" class="link-btn" data-action="import-backup">恢复备份</button>' +
        '<button type="button" class="link-btn" data-action="reset-statuses">清除学习状态</button>' +
      '</div>' +
    '</footer>';
  }

  function breadcrumbMarkup(items) {
    return '<nav class="breadcrumb" aria-label="面包屑">' + items.map(function (item, index) {
      var separator = index > 0 ? '<span class="sep" aria-hidden="true">›</span>' : '';
      var isLast = index === items.length - 1;
      if (isLast || !item.href) {
        return separator + '<span class="current"' + (isLast ? ' aria-current="page"' : '') + '>' + escapeHtml(item.label) + '</span>';
      }
      return separator + '<a href="' + escapeAttr(item.href) + '">' + escapeHtml(item.label) + '</a>';
    }).join('') + '</nav>';
  }

  function highlightMarkup(text, tokens) {
    var lower = String(text).toLowerCase();
    var ranges = [];

    tokens.forEach(function (token) {
      if (!token) return;
      var from = 0;
      var index = lower.indexOf(token, from);
      while (index !== -1) {
        ranges.push([index, index + token.length]);
        from = index + token.length;
        index = lower.indexOf(token, from);
      }
    });

    if (!ranges.length) return escapeHtml(text);

    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    ranges.forEach(function (range) {
      var last = merged[merged.length - 1];
      if (last && range[0] <= last[1]) {
        last[1] = Math.max(last[1], range[1]);
      } else {
        merged.push([range[0], range[1]]);
      }
    });

    var html = '';
    var position = 0;
    merged.forEach(function (range) {
      html += escapeHtml(text.slice(position, range[0]));
      html += '<mark>' + escapeHtml(text.slice(range[0], range[1])) + '</mark>';
      position = range[1];
    });
    html += escapeHtml(text.slice(position));
    return html;
  }

  /* ---------- 页面：总览 ---------- */

  function domainCardMarkup(domain, index) {
    var stats = domainStats.get(domain.id);
    return '<a class="domain-card domain-' + domain.id + '" href="#/' + domain.id + '">' +
      '<div class="domain-card-top">' +
        '<span class="domain-mark" aria-hidden="true">' + domainMark(domain) + '</span>' +
        '<span class="domain-card-tag">DOMAIN ' + pad2(index + 1) + '</span>' +
      '</div>' +
      '<h3>' + escapeHtml(domain.title) + '</h3>' +
      '<p>' + escapeHtml(domain.intro) + '</p>' +
      '<div class="domain-card-meta">' +
        '<span><strong>' + stats.modules + '</strong> 模块</span>' +
        '<span><strong>' + stats.groups + '</strong> 分组</span>' +
        '<span><strong>' + stats.uniqueItems.toLocaleString('zh-CN') + '</strong> 条目</span>' +
        '<span><strong>' + stats.tables + '</strong> 总表</span>' +
      '</div>' +
      progressMarkup(domain.id, 'compact') +
      '<span class="domain-card-link">进入体系 <span class="arrow" aria-hidden="true">→</span></span>' +
    '</a>';
  }

  function renderOverview() {
    var totals = { modules: 0, groups: 0, tables: 0 };
    var allStats = progressStats('all');
    DATA.forEach(function (domain) {
      var stats = domainStats.get(domain.id);
      totals.modules += stats.modules;
      totals.groups += stats.groups;
      totals.tables += stats.tables;
    });

    ui.main.innerHTML =
      '<div class="view">' +
        '<section class="hero">' +
          '<div class="hero-content">' +
            '<p class="eyebrow">KNOWLEDGE MAP · 2026</p>' +
            '<h1>把硬技能，<span class="grad">收进一张图</span></h1>' +
            '<p class="hero-lead">整合《计算机硬技能体系（2026）》与《机械领域硬技能体系（2026）》。模块树用于系统浏览，分类总表用于横向检索；同一个条目可以在两个领域中互相定位。</p>' +
            '<div class="hero-actions">' +
              '<a class="btn btn-primary" href="#/computer">浏览计算机体系 <span aria-hidden="true">→</span></a>' +
              '<a class="btn" href="#/mechanical">浏览机械体系 <span aria-hidden="true">→</span></a>' +
            '</div>' +
            '<div class="hero-stats">' +
              '<div class="hero-stat"><strong>' + DATA.length + '</strong><span>大领域</span></div>' +
              '<div class="hero-stat"><strong>' + totals.modules + '</strong><span>个模块</span></div>' +
              '<div class="hero-stat"><strong>' + totals.groups + '</strong><span>个分组</span></div>' +
              '<div class="hero-stat"><strong>' + totalUniqueKeys.size.toLocaleString('zh-CN') + '</strong><span>个可检索条目</span></div>' +
            '</div>' +
            '<div class="hero-study-links" aria-label="学习记录入口">' +
              '<a class="hero-study-link" href="#/learning">' +
                '<span class="hero-study-dot tri-dot-learning" aria-hidden="true"></span>' +
                '<span>在学目录</span>' +
                '<strong data-status-count="learning">' + allStats.learning.toLocaleString('zh-CN') + '</strong>' +
                '<span class="arrow" aria-hidden="true">→</span>' +
              '</a>' +
              '<a class="hero-study-link" href="#/done">' +
                '<span class="hero-study-dot tri-dot-done" aria-hidden="true"></span>' +
                '<span>已学目录</span>' +
                '<strong data-status-count="done">' + allStats.done.toLocaleString('zh-CN') + '</strong>' +
                '<span class="arrow" aria-hidden="true">→</span>' +
              '</a>' +
              '<a class="hero-study-link" href="#/pushes">' +
                '<span class="hero-study-dot tri-dot-push" aria-hidden="true"></span>' +
                '<span>推送记录</span>' +
                '<strong data-push-history-count>' + pushHistory.length.toLocaleString('zh-CN') + '</strong>' +
                '<span class="arrow" aria-hidden="true">→</span>' +
              '</a>' +
              '<a class="hero-study-link" href="#/diary">' +
                '<span class="hero-study-dot tri-dot-note" aria-hidden="true"></span>' +
                '<span>学习日记</span>' +
                '<strong data-diary-count>' + diaryCountLabel() + '</strong>' +
                '<span class="arrow" aria-hidden="true">→</span>' +
              '</a>' +
            '</div>' +
          '</div>' +
        '</section>' +
        '<section class="domain-grid" aria-label="领域">' + DATA.map(domainCardMarkup).join('') + '</section>' +
        '<section class="feature-grid" aria-label="使用方式">' +
          '<div class="feature"><div class="feature-icon">' + ICON.search + '</div><h3>名称与路径检索</h3><p>在顶部输入名称、工具或标准号；多个关键词用空格分隔。搜索同时覆盖模块树与分类总表。</p></div>' +
          '<div class="feature"><div class="feature-icon">' + ICON.target + '</div><h3>跨领域定位</h3><p>点击任意条目，查看它在计算机与机械体系中的全部出现位置，并一键跳转。</p></div>' +
          '<div class="feature"><div class="feature-icon">' + ICON.check + '</div><h3>学习状态与打卡</h3><p>把每个条目标记为未学习、在学中或已学完；大模块会按三种状态显示灰、青蓝、绿占比。每天还可打卡记录学习节奏。</p></div>' +
        '</section>' +
        siteFooterMarkup() +
      '</div>';

    setPageTitle('Skills 硬技能体系（2026）');
  }

  /* ---------- 页面：领域总览 ---------- */

  function renderDomain(domain) {
    var stats = domainStats.get(domain.id);
    var index = DATA.indexOf(domain);

    var sectionCards = domain.sections.map(function (section, sectionIndex) {
      var count = sectionCounts.get(domain.id).get(section.id) || 0;
      return '<a class="section-card" href="#/' + domain.id + '/section/' + section.id + '">' +
        '<div class="section-card-top"><span class="section-num">' + pad2(section.num || sectionIndex + 1) + '</span><span class="arrow" aria-hidden="true">→</span></div>' +
        '<h3>' + escapeHtml(section.title) + '</h3>' +
        '<p class="section-desc">' + escapeHtml(section.desc || '') + '</p>' +
        '<div class="section-card-meta"><span>' + section.groups.length + ' 分组</span><span>' + count + ' 条目</span></div>' +
        progressMarkup(sectionScopeKey(domain.id, section.id), 'mini') +
      '</a>';
    }).join('');

    var tablePreview = domain.tables.slice(0, 4).map(function (table) {
      return table.id + ' ' + table.title;
    }).join('、') + (domain.tables.length > 4 ? ' 等 ' + domain.tables.length + ' 张' : '');

    ui.main.innerHTML =
      '<div class="view domain-' + domain.id + '">' +
        breadcrumbMarkup([
          { label: '总览', href: '#/' },
          { label: shortTitle(domain) }
        ]) +
        '<section class="domain-hero">' +
          '<div class="domain-hero-inner">' +
            '<span class="domain-mark" aria-hidden="true">' + domainMark(domain) + '</span>' +
            '<div class="domain-hero-body">' +
              '<p class="eyebrow">DOMAIN ' + pad2(index + 1) + ' · 2026</p>' +
              '<h1 class="page-title">' + escapeHtml(domain.title) + '</h1>' +
              '<p class="page-desc">' + escapeHtml(domain.intro) + '</p>' +
              '<div class="meta-row">' +
                '<span class="meta-chip"><strong>' + stats.modules + '</strong> 模块</span>' +
                '<span class="meta-chip"><strong>' + stats.groups + '</strong> 分组</span>' +
                '<span class="meta-chip"><strong>' + stats.uniqueItems.toLocaleString('zh-CN') + '</strong> 条目</span>' +
                '<span class="meta-chip"><strong>' + stats.tables + '</strong> 分类总表</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="domain-hero-progress">' + progressMarkup(domain.id, 'full') + '</div>' +
        '</section>' +
        '<div class="section-heading"><h2>模块树</h2><span>' + stats.modules + ' 个模块</span></div>' +
        '<div class="section-grid">' + sectionCards + '</div>' +
        '<a class="tables-banner" href="#/' + domain.id + '/tables">' +
          '<div>' +
            '<span class="tables-banner-label">CROSS INDEX</span>' +
            '<h3>分类总表</h3>' +
            '<p>按对象类型横向索引：' + escapeHtml(tablePreview) + '。</p>' +
          '</div>' +
          '<span class="btn btn-small">查看总表 <span aria-hidden="true">→</span></span>' +
        '</a>' +
        siteFooterMarkup() +
      '</div>';

    setPageTitle(domain.title + ' · Skills 硬技能体系');
  }

  /* ---------- 页面：模块 ---------- */

  function groupMarkup(group, index) {
    var itemCount = group.blocks.reduce(function (sum, block) { return sum + block.items.length; }, 0);
    var blocks = group.blocks.map(function (block) {
      return (block.label ? '<div class="block-label">' + escapeHtml(block.label) + '</div>' : '') +
        '<div class="chips">' + block.items.map(chipMarkup).join('') + '</div>';
    }).join('');

    return '<section class="group" id="group-' + escapeAttr(group.id) + '" data-group-id="' + escapeAttr(group.id) + '">' +
      '<div class="group-head">' +
        '<div class="group-title-wrap"><span class="group-index">' + pad2(index + 1) + '</span><h2>' + escapeHtml(group.title) + '</h2></div>' +
        '<span class="group-count">' + itemCount + ' 项</span>' +
      '</div>' +
      (group.desc ? '<p class="group-desc">' + escapeHtml(group.desc) + '</p>' : '') +
      blocks +
    '</section>';
  }

  function pagerMarkup(domain, section, direction) {
    return '<a class="pager-link ' + direction + '" href="#/' + domain.id + '/section/' + section.id + '">' +
      '<span class="pager-label">' + (direction === 'prev' ? '← 上一模块' : '下一模块 →') + '</span>' +
      '<span class="pager-title">' + escapeHtml(section.title) + '</span>' +
    '</a>';
  }

  function safeExternalUrl(raw) {
    var url = String(raw || '').trim();
    return /^https?:\/\//i.test(url) ? url : '';
  }

  function loadPushLearned() {
    var map = new Map();
    try {
      var raw = localStorage.getItem(PUSH_LEARNED_KEY);
      if (!raw) return map;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return map;
      Object.keys(data).forEach(function (key) {
        if (!Array.isArray(data[key])) return;
        var urls = new Set();
        data[key].forEach(function (url) {
          if (typeof url === 'string' && url) urls.add(url);
        });
        if (urls.size) map.set(key, urls);
      });
    } catch (error) {
      /* ignore */
    }
    return map;
  }

  function savePushLearned() {
    var data = {};
    pushLearned.forEach(function (urls, key) {
      data[key] = Array.from(urls);
    });
    try {
      localStorage.setItem(PUSH_LEARNED_KEY, JSON.stringify(data));
    } catch (error) {
      /* ignore */
    }
    notifyLearningDataChanged(PUSH_LEARNED_KEY);
  }

  function markPushResultLearned(itemKey, url) {
    if (!itemKey || !url) return;
    var urls = pushLearned.get(itemKey);
    if (!urls) {
      urls = new Set();
      pushLearned.set(itemKey, urls);
    }
    urls.add(url);
    savePushLearned();
    markPushHistoryLearned(itemKey, url);
  }

  function loadPushHistory() {
    var list = [];
    try {
      var raw = localStorage.getItem(PUSH_HISTORY_KEY);
      if (!raw) return list;
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return list;
      data.forEach(function (entry) {
        if (entry && typeof entry === 'object' && entry.id && entry.url && entry.itemKey) list.push(entry);
      });
    } catch (error) {
      /* ignore */
    }
    return list;
  }

  function savePushHistory() {
    try {
      localStorage.setItem(PUSH_HISTORY_KEY, JSON.stringify(pushHistory));
    } catch (error) {
      /* ignore */
    }
    notifyLearningDataChanged(PUSH_HISTORY_KEY);
  }

  function pushHistoryId(itemKey, url) {
    return itemKey + '|' + url;
  }

  function findPushHistoryEntry(itemKey, url) {
    var id = pushHistoryId(itemKey, url);
    for (var i = 0; i < pushHistory.length; i += 1) {
      if (pushHistory[i].id === id) return pushHistory[i];
    }
    return null;
  }

  function isPushHistoryLearned(entry) {
    if (!entry) return false;
    var urls = pushLearned.get(entry.itemKey);
    return !!(urls && urls.has(entry.url));
  }

  function pushHistoryLearnedCount() {
    return pushHistory.reduce(function (count, entry) {
      return count + (isPushHistoryLearned(entry) ? 1 : 0);
    }, 0);
  }

  function recordPushHistory(target, results) {
    if (!target || !Array.isArray(results) || !results.length) return;
    var now = Date.now();
    var changed = false;
    results.forEach(function (rec) {
      if (!rec || typeof rec.url !== 'string') return;
      var entry = findPushHistoryEntry(target.key, rec.url);
      var learned = isPushHistoryLearned({ itemKey: target.key, url: rec.url });
      if (!entry) {
        entry = {
          id: pushHistoryId(target.key, rec.url),
          itemKey: target.key,
          itemName: target.name,
          domainId: target.domain && target.domain.id ? target.domain.id : '',
          sectionId: target.section && target.section.id ? target.section.id : '',
          sectionTitle: target.section && target.section.title ? target.section.title : '',
          groupId: target.group && target.group.id ? target.group.id : '',
          groupTitle: target.group && target.group.title ? target.group.title : '',
          url: rec.url,
          title: rec.title || '',
          source: rec.source || '',
          preview: rec.preview || '',
          kind: rec.kind || '网页',
          firstShownAt: now,
          lastShownAt: now,
          timesShown: 1,
          learnedAt: learned ? now : null
        };
        pushHistory.unshift(entry);
      } else {
        entry.title = rec.title || entry.title;
        entry.source = rec.source || entry.source;
        entry.preview = rec.preview || entry.preview;
        entry.kind = rec.kind || entry.kind;
        entry.itemName = target.name || entry.itemName;
        entry.domainId = target.domain && target.domain.id ? target.domain.id : entry.domainId;
        entry.sectionId = target.section && target.section.id ? target.section.id : entry.sectionId;
        entry.sectionTitle = target.section && target.section.title ? target.section.title : entry.sectionTitle;
        entry.groupId = target.group && target.group.id ? target.group.id : entry.groupId;
        entry.groupTitle = target.group && target.group.title ? target.group.title : entry.groupTitle;
        entry.lastShownAt = now;
        entry.timesShown = (entry.timesShown || 1) + 1;
        if (learned && !entry.learnedAt) entry.learnedAt = now;
      }
      changed = true;
    });
    if (!changed) return;
    pushHistory.sort(function (a, b) {
      return (b.firstShownAt || 0) - (a.firstShownAt || 0);
    });
    if (pushHistory.length > PUSH_HISTORY_LIMIT) pushHistory.length = PUSH_HISTORY_LIMIT;
    savePushHistory();
    updatePushHistoryCountUI();
  }

  function markPushHistoryLearned(itemKey, url) {
    var entry = findPushHistoryEntry(itemKey, url);
    if (!entry) return;
    entry.learnedAt = Date.now();
    savePushHistory();
    updatePushHistoryCountUI();
  }

  function updatePushHistoryCountUI() {
    var count = pushHistory.length.toLocaleString('zh-CN');
    var learnedCount = pushHistoryLearnedCount().toLocaleString('zh-CN');
    document.querySelectorAll('[data-push-history-count]').forEach(function (element) {
      element.textContent = count;
    });
    document.querySelectorAll('[data-push-history-learned-count]').forEach(function (element) {
      element.textContent = learnedCount;
    });
  }

  function formatPushHistoryTime(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    var now = new Date();
    var datePart = date.getFullYear() === now.getFullYear()
      ? (date.getMonth() + 1) + '月' + date.getDate() + '日'
      : date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日';
    return datePart + ' ' + pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function pushUnseenResults(itemKey, results) {
    var learned = pushLearned.get(itemKey);
    var seen = new Set();
    return (results || []).filter(function (rec) {
      if (!rec || typeof rec.url !== 'string' || !/^https?:\/\//i.test(rec.url)) return false;
      if (isBlockedPushUrl(rec.url)) return false;
      if (learned && learned.has(rec.url)) return false;
      if (seen.has(rec.url)) return false;
      seen.add(rec.url);
      return true;
    });
  }

  function samplePushResults(results, limit) {
    var array = (results || []).slice();
    for (var i = array.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = array[i];
      array[i] = array[j];
      array[j] = temp;
    }
    return array.slice(0, limit || 3);
  }

  function sectionItemList(domain, section) {
    var cacheKey = domain.id + '|' + section.id;
    if (sectionItemCache.has(cacheKey)) return sectionItemCache.get(cacheKey);
    var seen = new Set();
    var items = [];
    section.groups.forEach(function (group) {
      group.blocks.forEach(function (block) {
        block.items.forEach(function (name) {
          var key = normalizeKey(name);
          if (seen.has(key)) return;
          seen.add(key);
          items.push({ key: key, name: name, group: group, section: section, domain: domain });
        });
      });
    });
    sectionItemCache.set(cacheKey, items);
    return items;
  }

  function sectionLearningItems(domain, section) {
    return sectionItemList(domain, section).filter(function (item) {
      return statuses.get(item.key) === 'learning';
    });
  }

  function sectionPushContext(domain, section) {
    var learning = sectionLearningItems(domain, section);
    if (learning.length) return { mode: 'learning', items: learning };
    return { mode: 'explore', items: sectionItemList(domain, section) };
  }

  function shufflePushItems(items) {
    var array = items.slice();
    for (var i = array.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = array[i];
      array[i] = array[j];
      array[j] = temp;
    }
    return array;
  }

  function isCurrentSection(domain, section) {
    return state.route.name === 'section' && state.route.domain === domain && state.route.section === section;
  }

  function replaceWebPicksSection(domain, section, markup) {
    if (!isCurrentSection(domain, section)) return;
    var current = ui.main.querySelector('.web-picks');
    if (!current) return;
    if (markup) current.outerHTML = markup;
    else current.parentNode.removeChild(current);
  }

  function pushSearchUrl(target) {
    return 'https://cn.bing.com/search?q=' + encodeURIComponent(target.name);
  }

  function webPicksLiveHeaderMarkup(domain, section, target, disableNext, mode) {
    var context = section.title;
    if (target.group && target.group.title) context += ' · ' + target.group.title;
    var modeLabel = mode === 'explore' ? '随机' : '在学';
    return '<div class="web-picks-head">' +
      '<div class="web-picks-heading">' +
        '<span class="web-picks-icon" aria-hidden="true">' + ICON.search + '</span>' +
        '<div>' +
          '<h2 id="web-picks-title">为你推送</h2>' +
          '<p class="web-picks-match"><span class="web-picks-match-tag">' + modeLabel + '</span>' +
            '<strong>' + escapeHtml(target.name) + '</strong>' +
            '<span class="web-picks-match-context">' + escapeHtml(context) + '</span>' +
          '</p>' +
        '</div>' +
      '</div>' +
      '<div class="web-picks-actions">' +
        '<a class="web-picks-history" href="#/pushes">历史</a>' +
        '<button type="button" class="web-picks-refresh" data-action="push-next"' + (disableNext ? ' disabled' : '') + '>换一批</button>' +
        '<a class="web-picks-search" href="' + escapeAttr(pushSearchUrl(target)) + '" target="_blank" rel="noopener noreferrer" aria-label="在网络上搜索更多' + escapeAttr(target.name) + '相关讲解">全网搜索' + ICON.external + '</a>' +
      '</div>' +
    '</div>';
  }

  function webPickLiveMarkup(rec, target) {
    var url = safeExternalUrl(rec.url);
    if (!url) return '';
    var title = rec.title || url;
    var preview = rec.preview || '';
    return '<article class="web-pick web-pick-live" data-push-item="' + escapeAttr(target.key) + '" data-push-url="' + escapeAttr(url) + '">' +
      '<div class="web-pick-top web-pick-top-live">' +
        '<span class="web-pick-kind">' + escapeHtml(rec.kind || '网页') + '</span>' +
        '<button type="button" class="web-pick-learned" data-action="push-learned" aria-label="把这条推送标记为已学完">' + ICON.check + '<span>已学完</span></button>' +
      '</div>' +
      '<h3 class="web-pick-title"><a href="' + escapeAttr(url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(title) + '</a></h3>' +
      (preview ? '<p class="web-pick-preview">' + escapeHtml(preview) + '</p>' : '') +
      '<div class="web-pick-foot">' +
        '<span class="web-pick-source">' + escapeHtml(rec.source || '网络资料') + '</span>' +
        '<a class="web-pick-more" href="' + escapeAttr(url) + '" target="_blank" rel="noopener noreferrer">阅读全文' + ICON.external + '</a>' +
      '</div>' +
    '</article>';
  }

  function webPicksLoadingMarkup(domain, section, target, mode) {
    var skeleton = '<div class="web-pick web-pick-skeleton" aria-hidden="true">' +
      '<span class="web-pick-top"><span class="skeleton-block skeleton-badge"></span><span class="skeleton-block skeleton-badge"></span></span>' +
      '<span class="skeleton-block skeleton-title"></span>' +
      '<span class="skeleton-block skeleton-line"></span>' +
      '<span class="skeleton-block skeleton-line"></span>' +
      '<span class="skeleton-block skeleton-line short"></span>' +
      '<span class="skeleton-block skeleton-foot"></span>' +
    '</div>';
    return '<section class="web-picks web-picks-live web-picks-loading" aria-busy="true" aria-labelledby="web-picks-title">' +
      webPicksLiveHeaderMarkup(domain, section, target, true, mode) +
      '<div class="web-picks-grid">' + skeleton + skeleton + skeleton + '</div>' +
    '</section>';
  }

  function webPicksLiveMarkup(domain, section, target, results, mode) {
    recordPushHistory(target, results);
    return '<section class="web-picks web-picks-live" aria-labelledby="web-picks-title">' +
      webPicksLiveHeaderMarkup(domain, section, target, false, mode) +
      '<div class="web-picks-grid">' + results.map(function (rec) { return webPickLiveMarkup(rec, target); }).join('') + '</div>' +
    '</section>';
  }

  function webPicksEmptyMarkup(domain, section, target, message, mode) {
    return '<section class="web-picks web-picks-live web-picks-empty-state" aria-labelledby="web-picks-title">' +
      webPicksLiveHeaderMarkup(domain, section, target, true, mode) +
      '<div class="web-picks-empty">' +
        '<p>' + escapeHtml(message) + '</p>' +
        '<button type="button" class="btn btn-small" data-action="push-reset">重新开始</button>' +
      '</div>' +
    '</section>';
  }

  function hasCjkText(value) {
    return /[\u3400-\u9fff]/.test(String(value || ''));
  }

  function cleanSearchText(value, limit) {
    var raw = String(value || '');
    var text = raw;
    if (/[&<>]/.test(raw)) {
      try {
        var doc = new DOMParser().parseFromString('<!doctype html><body>' + raw + '</body>', 'text/html');
        text = doc.body ? (doc.body.textContent || '') : raw;
      } catch (error) {
        text = raw.replace(/<[^>]*>/g, ' ');
      }
    }
    text = text.replace(/\s+/g, ' ').trim();
    if (limit && text.length > limit) text = text.slice(0, limit).trim() + '…';
    return text;
  }

  function pushSourceOfUrl(url) {
    try {
      return new URL(url).hostname.replace(/^www\./i, '');
    } catch (error) {
      return '网络资料';
    }
  }

  function isBlockedPushUrl(url) {
    try {
      var host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
      for (var i = 0; i < PUSH_BLOCKED_HOSTS.length; i += 1) {
        var blocked = PUSH_BLOCKED_HOSTS[i];
        if (host === blocked || host.length > blocked.length && host.slice(-(blocked.length + 1)) === '.' + blocked) return true;
      }
      return false;
    } catch (error) {
      return true;
    }
  }

  function normalizePushResults(list) {
    var seen = new Set();
    var results = [];
    (list || []).forEach(function (rec) {
      if (!rec || typeof rec !== 'object') return;
      var url = safeExternalUrl(rec.url);
      if (!url || isBlockedPushUrl(url)) return;
      var title = cleanSearchText(rec.title || url, 180);
      if (!title) return;
      var key = url.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      results.push({
        title: title,
        url: url,
        source: rec.source || pushSourceOfUrl(url),
        preview: cleanSearchText(rec.preview || '', 280) || title,
        kind: rec.kind || '网页'
      });
    });
    return results;
  }

  function fetchPushWithTimeout(url, options, timeoutMs) {
    var requestOptions = { headers: options && options.headers ? options.headers : {} };
    var timer = null;
    if (typeof AbortController !== 'undefined') {
      var controller = new AbortController();
      requestOptions.signal = controller.signal;
      timer = window.setTimeout(function () { controller.abort(); }, timeoutMs);
    }
    return fetch(url, requestOptions).finally(function () {
      if (timer) window.clearTimeout(timer);
    });
  }

  function prefersClientPush() {
    var host = String(location.hostname || '');
    return /(^|\.)github\.io$/i.test(host) || /(^|\.)github\.pages\.dev$/i.test(host);
  }

  function pushSearchQuery(item) {
    var name = item && item.name ? item.name : '';
    var group = item && item.group && item.group.title ? item.group.title : '';
    var cjk = hasCjkText(name);
    return {
      hasCjk: cjk,
      group: group,
      query: !cjk && group ? name + ' ' + group : name
    };
  }

  function fetchPushServer(item) {
    var apiBase = location.protocol === 'file:' ? 'http://localhost/skills/api/push.php' : 'api/push.php';
    var url = apiBase + '?item=' + encodeURIComponent(item.name) +
      '&group=' + encodeURIComponent(item.group && item.group.title ? item.group.title : '');
    return fetchPushWithTimeout(url, { headers: { Accept: 'application/json' } }, 15000).then(function (response) {
      if (!response.ok) throw new Error('检索请求失败：HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!data || data.ok !== true || !Array.isArray(data.items)) throw new Error('检索结果无效');
      return normalizePushResults(data.items);
    });
  }

  function fetchPushRssVariant(bingUrl) {
    var url = PUSH_RSS2JSON_ENDPOINT + encodeURIComponent(bingUrl);
    return fetchPushWithTimeout(url, { headers: { Accept: 'application/json' } }, 12000).then(function (response) {
      if (!response.ok) throw new Error('RSS 请求失败：HTTP ' + response.status);
      return response.json();
    }).then(function (data) {
      if (!data || data.status !== 'ok' || !Array.isArray(data.items)) throw new Error('RSS 结果无效');
      return normalizePushResults(data.items.map(function (entry) {
        return {
          title: entry.title,
          url: entry.link,
          preview: entry.description,
          kind: '网页'
        };
      }));
    });
  }

  function fetchPushRss(query) {
    var variants = [
      'https://cn.bing.com/search?format=rss&q=' + encodeURIComponent(query) + '&setmkt=zh-CN&setlang=zh-Hans',
      'https://cn.bing.com/search?format=rss&q=' + encodeURIComponent(query) + '&setlang=zh-Hans&cc=CN',
      'https://www.bing.com/search?format=rss&q=' + encodeURIComponent(query)
    ];
    var chain = Promise.resolve([]);
    variants.forEach(function (bingUrl) {
      chain = chain.then(function (results) {
        if (results.length) return results;
        return fetchPushRssVariant(bingUrl).catch(function () { return []; });
      });
    });
    return chain;
  }

  function fetchPushBingHtml(query) {
    var bingUrl = 'https://cn.bing.com/search?q=' + encodeURIComponent(query) + '&setlang=zh-Hans&cc=CN';
    var url = PUSH_ALLORIGINS_ENDPOINT + encodeURIComponent(bingUrl);
    return fetchPushWithTimeout(url, { headers: { Accept: 'text/html' } }, 9000).then(function (response) {
      if (!response.ok) throw new Error('Bing HTML 请求失败：HTTP ' + response.status);
      return response.text();
    }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var nodes = doc.querySelectorAll('li.b_algo');
      var list = [];
      for (var i = 0; i < nodes.length && list.length < 10; i += 1) {
        var node = nodes[i];
        var link = node.querySelector('h2 a');
        if (!link) continue;
        var href = String(link.getAttribute('href') || '').trim();
        if (!/^https?:\/\//i.test(href)) continue;
        var caption = node.querySelector('.b_caption p') || node.querySelector('p');
        list.push({
          title: link.textContent,
          url: href,
          preview: caption ? caption.textContent : '',
          kind: '网页'
        });
      }
      return normalizePushResults(list);
    });
  }

  function fetchPushBaike(keyword) {
    var term = String(keyword || '').trim();
    if (!term) return Promise.resolve([]);
    return new Promise(function (resolve) {
      var callbackName = '__skillsBaikeCb' + (++pushJsonpSeq) + '_' + Math.random().toString(36).slice(2, 8);
      var script = document.createElement('script');
      var settled = false;
      var timer = window.setTimeout(function () {
        cleanup();
        resolve([]);
      }, 9000);

      function cleanup() {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try { delete window[callbackName]; } catch (error) { window[callbackName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      window[callbackName] = function (data) {
        cleanup();
        if (!data || !data.title) {
          resolve([]);
          return;
        }
        var url = safeExternalUrl(data.url || data.wapUrl || ('https://baike.baidu.com/item/' + encodeURIComponent(data.title)));
        if (!url || isBlockedPushUrl(url)) {
          resolve([]);
          return;
        }
        var title = cleanSearchText(data.title, 180);
        if (!title) {
          resolve([]);
          return;
        }
        resolve([{
          title: title,
          url: url,
          source: '百度百科',
          preview: cleanSearchText(data.abstract || data.desc || '', 300) || '百度百科词条',
          kind: '百科'
        }]);
      };

      script.async = true;
      script.onerror = function () {
        cleanup();
        resolve([]);
      };
      script.src = PUSH_BAIKE_ENDPOINT + encodeURIComponent(term) + '&callback=' + encodeURIComponent(callbackName);
      document.head.appendChild(script);
    });
  }

  function fetchPushClient(item) {
    var info = pushSearchQuery(item);
    if (info.hasCjk) {
      var terms = [item.name];
      if (info.group && info.group !== item.name && hasCjkText(info.group)) terms.push(info.group);
      return Promise.all(terms.map(fetchPushBaike)).then(function (groups) {
        var merged = [];
        groups.forEach(function (list) { merged = merged.concat(list); });
        merged = normalizePushResults(merged);
        if (merged.length) return merged;
        return fetchPushBingHtml(info.query).catch(function () { return []; }).then(function (htmlResults) {
          if (htmlResults.length) return htmlResults;
          return fetchPushRss(info.query).catch(function () { return []; });
        });
      });
    }
    return fetchPushRss(info.query).then(function (results) {
      if (results.length || info.query === item.name) return results;
      return fetchPushRss(item.name).catch(function () { return []; });
    }).catch(function () { return []; }).then(function (results) {
      if (results.length >= 3) return results;
      return fetchPushBingHtml(info.query).catch(function () { return []; }).then(function (htmlResults) {
        var merged = normalizePushResults(results.concat(htmlResults));
        if (merged.length >= 3) return merged;
        return fetchPushBaike(item.name).catch(function () { return []; }).then(function (baikeResults) {
          return normalizePushResults(merged.concat(baikeResults));
        });
      });
    });
  }

  function webPicksErrorMarkup(domain, section, target, message, mode) {
    return '<section class="web-picks web-picks-live web-picks-empty-state" aria-labelledby="web-picks-title">' +
      webPicksLiveHeaderMarkup(domain, section, target, true, mode) +
      '<div class="web-picks-empty">' +
        '<p>' + escapeHtml(message) + '</p>' +
        '<button type="button" class="btn btn-small" data-action="push-retry">重新检索</button>' +
      '</div>' +
    '</section>';
  }

  function fetchPushResults(item) {
    var cacheKey = item.key + '|' + (item.group && item.group.title ? item.group.title : '');
    if (pushCache.has(cacheKey)) return Promise.resolve(pushCache.get(cacheKey));
    var load;
    if (prefersClientPush() || pushServerUnavailable) {
      load = fetchPushClient(item);
    } else {
      load = fetchPushServer(item).then(function (results) {
        if (results.length) return results;
        return fetchPushClient(item);
      }).catch(function () {
        pushServerUnavailable = true;
        return fetchPushClient(item);
      });
    }
    return load.then(function (results) {
      var normalized = normalizePushResults(results);
      if (normalized.length) pushCache.set(cacheKey, normalized);
      return normalized;
    });
  }

  function tryNextPushTarget(sequence) {
    if (!pushState || sequence !== pushRequestSeq || pushState.sequence !== sequence) return;
    var domain = pushState.domain;
    var section = pushState.section;
    if (!isCurrentSection(domain, section)) return;
    if (pushState.attempts >= 4 || !pushState.queue.length) {
      if (pushState.sawItems) {
        var emptyMessage = pushState.mode === 'explore'
          ? '这个模块暂时没有更多网络讲解了。'
          : '这个模块的在学条目暂时没有更多网络讲解了。';
        replaceWebPicksSection(domain, section, webPicksEmptyMarkup(domain, section, pushState.target, emptyMessage, pushState.mode));
      } else if (pushState.target) {
        replaceWebPicksSection(domain, section, webPicksErrorMarkup(domain, section, pushState.target, '暂时没有检索到网络讲解，请稍后重试。', pushState.mode));
      }
      return;
    }
    var target = pushState.queue.shift();
    pushState.target = target;
    pushState.results = [];
    pushState.attempts += 1;
    replaceWebPicksSection(domain, section, webPicksLoadingMarkup(domain, section, target, pushState.mode));
    fetchPushResults(target).then(function (results) {
      if (!pushState || sequence !== pushRequestSeq || pushState.sequence !== sequence) return;
      if (!isCurrentSection(domain, section)) return;
      pushState.results = results;
      if (results.length) pushState.sawItems = true;
      var unseen = pushUnseenResults(target.key, results);
      if (unseen.length) {
        replaceWebPicksSection(domain, section, webPicksLiveMarkup(domain, section, target, samplePushResults(unseen, 3), pushState.mode));
      } else {
        tryNextPushTarget(sequence);
      }
    }).catch(function () {
      if (!pushState || sequence !== pushRequestSeq || pushState.sequence !== sequence) return;
      if (!isCurrentSection(domain, section)) return;
      replaceWebPicksSection(domain, section, webPicksErrorMarkup(domain, section, target, '网络检索暂时失败，请稍后重试。', pushState.mode));
    });
  }

  function startPushCycle(domain, section, preferredKey, excludeKey) {
    var context = sectionPushContext(domain, section);
    var items = context.items;
    if (!items.length) {
      pushRequestSeq += 1;
      pushState = null;
      replaceWebPicksSection(domain, section, '');
      return;
    }
    var candidates = excludeKey ? items.filter(function (item) { return item.key !== excludeKey; }) : items.slice();
    if (!candidates.length) {
      var fallbackTarget = items.find(function (item) { return item.key === excludeKey; }) || items[0];
      pushRequestSeq += 1;
      pushState = null;
      replaceWebPicksSection(domain, section, webPicksEmptyMarkup(domain, section, fallbackTarget, '这个条目的网络讲解都看完了。', context.mode));
      return;
    }
    var preferred = null;
    if (preferredKey) {
      preferred = candidates.find(function (item) { return item.key === preferredKey; }) || null;
    }
    var target = preferred || candidates[Math.floor(Math.random() * candidates.length)];
    var queue = [target].concat(shufflePushItems(candidates.filter(function (item) {
      return item.key !== target.key;
    })));
    var sequence = ++pushRequestSeq;
    pushState = {
      domain: domain,
      section: section,
      mode: context.mode,
      sequence: sequence,
      queue: queue,
      target: target,
      results: [],
      attempts: 0,
      sawItems: false
    };
    replaceWebPicksSection(domain, section, webPicksLoadingMarkup(domain, section, target, context.mode));
    tryNextPushTarget(sequence);
  }

  function startSectionPush(domain, section, preferredKey) {
    startPushCycle(domain, section, preferredKey, null);
  }

  function refreshSectionPushAfterStatusChange(key) {
    if (state.route.name !== 'section') return;
    var domain = state.route.domain;
    var section = state.route.section;
    var found = sectionItemList(domain, section).some(function (item) {
      return item.key === key;
    });
    if (!found) return;
    startSectionPush(domain, section, statuses.get(key) === 'learning' ? key : null);
  }

  function renderSection(domain, section) {
    pushRequestSeq += 1;
    pushState = null;
    var sectionIndex = domain.sections.indexOf(section);
    var count = sectionCounts.get(domain.id).get(section.id) || 0;
    var pushContext = sectionPushContext(domain, section);
    var pushItems = pushContext.items;
    var pushTarget = pushItems.length
      ? pushItems[Math.floor(Math.random() * pushItems.length)]
      : null;
    var pushMarkup = pushTarget
      ? webPicksLoadingMarkup(domain, section, pushTarget, pushContext.mode)
      : '';
    var toc = section.groups.map(function (group, index) {
      return '<a class="toc-pill" href="#/' + domain.id + '/section/' + section.id + '?group=' + encodeURIComponent(group.id) + '">' +
        '<span class="num">' + pad2(index + 1) + '</span>' + escapeHtml(group.title) +
      '</a>';
    }).join('');
    var groups = section.groups.map(groupMarkup).join('');
    var prev = domain.sections[sectionIndex - 1];
    var next = domain.sections[sectionIndex + 1];

    ui.main.innerHTML =
      '<div class="view domain-' + domain.id + '">' +
        breadcrumbMarkup([
          { label: '总览', href: '#/' },
          { label: shortTitle(domain), href: '#/' + domain.id },
          { label: section.title }
        ]) +
        '<header class="page-head">' +
          '<div class="title-row">' +
            '<span class="index-badge">' + pad2(section.num || sectionIndex + 1) + '</span>' +
            '<h1 class="page-title">' + escapeHtml(section.title) + '</h1>' +
          '</div>' +
          '<p class="page-desc">' + escapeHtml(section.desc || '') + '</p>' +
          '<div class="meta-row">' +
            '<span class="meta-chip"><strong>' + section.groups.length + '</strong> 分组</span>' +
            '<span class="meta-chip"><strong>' + count + '</strong> 条目</span>' +
            '<span class="meta-chip">' + escapeHtml(shortTitle(domain)) + '</span>' +
          '</div>' +
        '</header>' +
        '<nav class="toc-row" aria-label="本模块分组">' + toc + '</nav>' +
        '<div class="section-progress">' + progressMarkup(sectionScopeKey(domain.id, section.id), 'full') + '</div>' +
        pushMarkup +
        '<section class="section-panel">' + groups + '</section>' +
        '<nav class="pager" aria-label="模块翻页">' +
          (prev ? pagerMarkup(domain, prev, 'prev') : '<span></span>') +
          (next ? pagerMarkup(domain, next, 'next') : '<span></span>') +
        '</nav>' +
        siteFooterMarkup() +
      '</div>';

    setPageTitle(section.title + ' · ' + shortTitle(domain) + ' · Skills 硬技能体系');

    if (pushTarget) {
      startSectionPush(domain, section, pushTarget.key);
    }
  }

  /* ---------- 页面：分类总表 ---------- */

  function tableMarkup(table) {
    var itemCount = table.rows.reduce(function (sum, row) { return sum + row.items.length; }, 0);
    var rows = table.rows.map(function (row) {
      return '<div class="table-row">' +
        '<div class="table-cat">' + escapeHtml(row.category) + '</div>' +
        '<div class="chips">' + row.items.map(chipMarkup).join('') + '</div>' +
      '</div>';
    }).join('');
    return '<section class="table-card" id="table-' + escapeAttr(table.id) + '" data-table-id="' + escapeAttr(table.id) + '">' +
      '<div class="table-card-head">' +
        '<span class="table-letter">' + escapeHtml(table.id) + '</span>' +
        '<div>' +
          '<h2>' + escapeHtml(table.title) + '</h2>' +
          (table.desc ? '<p class="table-card-desc">' + escapeHtml(table.desc) + '</p>' : '') +
        '</div>' +
        '<span class="group-count">' + itemCount + ' 项</span>' +
      '</div>' +
      rows +
    '</section>';
  }

  function tablePagerMarkup(domain, table, direction) {
    return '<a class="pager-link ' + direction + '" href="#/' + domain.id + '/tables/' + table.id + '">' +
      '<span class="pager-label">' + (direction === 'prev' ? '← 上一张总表' : '下一张总表 →') + '</span>' +
      '<span class="pager-title">' + escapeHtml(table.id) + ' ' + escapeHtml(table.title) + '</span>' +
    '</a>';
  }

  function renderTables(domain, table) {
    var tableList = table ? [table] : domain.tables;
    var toc = domain.tables.map(function (item) {
      return '<a class="toc-pill' + (table && item.id === table.id ? ' is-active' : '') + '" href="#/' + domain.id + '/tables/' + item.id + '">' +
        '<span class="num">' + escapeHtml(item.id) + '</span>' + escapeHtml(item.title) +
      '</a>';
    }).join('');
    var body = tableList.map(tableMarkup).join('');

    var pager = '';
    if (table) {
      var tableIndex = domain.tables.indexOf(table);
      var prevTable = domain.tables[tableIndex - 1];
      var nextTable = domain.tables[tableIndex + 1];
      pager = '<nav class="pager" aria-label="总表翻页">' +
        (prevTable ? tablePagerMarkup(domain, prevTable, 'prev') : '<span></span>') +
        (nextTable ? tablePagerMarkup(domain, nextTable, 'next') : '<span></span>') +
      '</nav>';
    }

    var crumbs = table
      ? [
          { label: '总览', href: '#/' },
          { label: shortTitle(domain), href: '#/' + domain.id },
          { label: '分类总表', href: '#/' + domain.id + '/tables' },
          { label: table.id + ' ' + table.title }
        ]
      : [
          { label: '总览', href: '#/' },
          { label: shortTitle(domain), href: '#/' + domain.id },
          { label: '分类总表' }
        ];

    ui.main.innerHTML =
      '<div class="view domain-' + domain.id + '">' +
        breadcrumbMarkup(crumbs) +
        '<header class="page-head">' +
          '<p class="eyebrow">CROSS INDEX</p>' +
          '<h1 class="page-title">' + (table ? escapeHtml(table.id + ' ' + table.title) : '分类总表') + '</h1>' +
          '<p class="page-desc">' + escapeHtml(table ? table.desc : domain.tablesIntro) + '</p>' +
          '<div class="meta-row">' +
            '<span class="meta-chip"><strong>' + domain.tables.length + '</strong> 张总表</span>' +
            (table ? '<span class="meta-chip"><strong>' + table.rows.length + '</strong> 个类别</span>' : '') +
          '</div>' +
        '</header>' +
        '<nav class="toc-row" aria-label="分类总表目录">' + toc + '</nav>' +
        '<section class="section-panel table-panel">' + body + '</section>' +
        pager +
        siteFooterMarkup() +
      '</div>';

    setPageTitle((table ? table.id + ' ' + table.title + ' · ' : '') + '分类总表 · ' + shortTitle(domain) + ' · Skills 硬技能体系');
  }

  /* ---------- 页面：搜索 ---------- */

  function scoreName(name, queryLower) {
    var lower = name.toLowerCase();
    if (lower === queryLower) return 0;
    if (lower.startsWith(queryLower)) return 1;
    if (lower.includes(queryLower)) return 2;
    return 3;
  }

  function titleEntryHref(entry) {
    if (entry.type === 'section') return '#/' + entry.domain.id + '/section/' + entry.section.id;
    if (entry.type === 'group') return '#/' + entry.domain.id + '/section/' + entry.section.id + '?group=' + encodeURIComponent(entry.group.id);
    return '#/' + entry.domain.id + '/tables/' + entry.table.id;
  }

  function titleEntryPath(entry) {
    if (entry.type === 'section') return shortTitle(entry.domain) + ' › 模块树';
    if (entry.type === 'group') return shortTitle(entry.domain) + ' › ' + entry.section.title;
    return shortTitle(entry.domain) + ' › 分类总表';
  }

  function titleResultMarkup(entry, tokens) {
    var typeLabel = entry.type === 'section' ? '模块' : entry.type === 'group' ? '分组' : '总表';
    return '<a class="result-row domain-' + entry.domain.id + '" href="' + escapeAttr(titleEntryHref(entry)) + '">' +
      '<span class="result-badge">' + typeLabel + '</span>' +
      '<span class="result-main">' +
        '<span class="result-name">' + highlightMarkup(entry.name, tokens) + '</span>' +
        '<span class="result-path">' + escapeHtml(titleEntryPath(entry)) + '</span>' +
      '</span>' +
      '<span class="result-domains">' + miniMarkMarkup(entry.domain.id) + '</span>' +
    '</a>';
  }

  function itemResultMarkup(match, tokens) {
    var record = match.record;
    var primary = match.occurrences[0];
    var domainIds = [];
    match.occurrences.forEach(function (occurrence) {
      if (domainIds.indexOf(occurrence.domain.id) === -1) domainIds.push(occurrence.domain.id);
    });

    var classes = ['result-row'];
    var status = getStatus(record.key);
    if (domainIds.length === 1) classes.push('domain-' + domainIds[0]);
    if (status === 'learning') classes.push('is-learning');
    else if (status === 'done') classes.push('is-done');

    return '<button type="button" class="' + classes.join(' ') + '" data-open-item="' + escapeAttr(record.name) + '" data-status="' + status + '">' +
      '<span class="result-badge result-badge-item">条目</span>' +
      '<span class="result-main">' +
        '<span class="result-name">' + highlightMarkup(record.name, tokens) + '</span>' +
        '<span class="result-path">' + escapeHtml(occurrencePath(primary)) + '</span>' +
      '</span>' +
      '<span class="result-domains">' + domainIds.map(miniMarkMarkup).join('') + '</span>' +
      '<span class="status-pill status-' + status + '" data-result-status>' + STATUS_LABELS[status] + '</span>' +
      '<span class="result-count">' + match.occurrences.length + ' 处</span>' +
    '</button>';
  }

  function emptyStateMarkup(query) {
    var suggestions = ['Python', '有限元', 'ISO 26262', 'ROS', 'Transformer'];
    return '<div class="empty-state">' +
      '<div class="empty-icon">' + ICON.search + '</div>' +
      '<h2>没有找到匹配内容</h2>' +
      '<p>没有与“' + escapeHtml(query) + '”匹配的条目。可以尝试更短的关键词，或检查错别字；多个关键词请用空格分隔。</p>' +
      '<div class="empty-suggestions">' + suggestions.map(function (item) {
        return '<a href="#/search/' + encodeURIComponent(item) + '">' + escapeHtml(item) + '</a>';
      }).join('') + '</div>' +
    '</div>';
  }

  function renderSearch(route) {
    var query = String(route.query || '').trim();
    var queryLower = query.toLowerCase();
    var tokens = queryLower.split(/\s+/).filter(Boolean);
    var scope = route.scope && domainsById.has(route.scope) ? route.scope : 'all';

    var titleMatches = [];
    titleEntries.forEach(function (entry) {
      if (scope !== 'all' && entry.domain.id !== scope) return;
      var lower = entry.searchText;
      if (!tokens.every(function (token) { return lower.includes(token); })) return;
      titleMatches.push({ entry: entry, score: scoreName(entry.name, queryLower), length: entry.name.length });
    });
    titleMatches.sort(function (a, b) {
      return a.score - b.score || a.length - b.length || a.entry.name.localeCompare(b.entry.name, 'zh-CN');
    });

    var itemMatches = [];
    itemIndex.forEach(function (record) {
      var lower = record.searchText;
      if (!tokens.every(function (token) { return lower.includes(token); })) return;
      var occurrences = scope === 'all'
        ? record.occurrences
        : record.occurrences.filter(function (occurrence) { return occurrence.domain.id === scope; });
      if (!occurrences.length) return;
      itemMatches.push({ record: record, occurrences: occurrences, score: scoreName(record.name, queryLower) });
    });
    itemMatches.sort(function (a, b) {
      return a.score - b.score || a.occurrences.length - b.occurrences.length || a.record.name.localeCompare(b.record.name, 'zh-CN');
    });

    var totalOccurrences = itemMatches.reduce(function (sum, match) { return sum + match.occurrences.length; }, 0);
    var empty = titleMatches.length === 0 && itemMatches.length === 0;

    function scopeChip(value, label) {
      var queryPart = value === 'all' ? '' : '?scope=' + value;
      return '<a class="filter-chip' + (scope === value ? ' is-active' : '') + '" href="#/search/' + encodeURIComponent(query) + queryPart + '">' + label + '</a>';
    }

    var titleSection = titleMatches.length
      ? '<section class="result-section">' +
          '<h2 class="result-section-title">模块与分组 <span>' + titleMatches.length + '</span></h2>' +
          '<div class="result-list">' + titleMatches.slice(0, MAX_TITLE_RESULTS).map(function (match) {
            return titleResultMarkup(match.entry, tokens);
          }).join('') + '</div>' +
          (titleMatches.length > MAX_TITLE_RESULTS ? '<p class="result-more">仅显示前 ' + MAX_TITLE_RESULTS + ' 个，请补充关键词缩小范围。</p>' : '') +
        '</section>'
      : '';

    var itemSection = itemMatches.length
      ? '<section class="result-section">' +
          '<h2 class="result-section-title">技能条目 <span>' + itemMatches.length + '</span></h2>' +
          '<div class="result-list">' + itemMatches.slice(0, MAX_ITEM_RESULTS).map(function (match) {
            return itemResultMarkup(match, tokens);
          }).join('') + '</div>' +
          (itemMatches.length > MAX_ITEM_RESULTS ? '<p class="result-more">仅显示前 ' + MAX_ITEM_RESULTS + ' 个，请补充关键词缩小范围。</p>' : '') +
        '</section>'
      : '';

    ui.main.innerHTML =
      '<div class="view ' + (scope === 'all' ? '' : 'domain-' + scope) + '">' +
        '<header class="page-head">' +
          '<p class="eyebrow">SEARCH</p>' +
          '<h1 class="page-title">搜索<span class="search-q">“' + escapeHtml(query) + '”</span></h1>' +
          '<p class="page-desc">找到 <strong>' + titleMatches.length + '</strong> 个模块/分组/总表、<strong>' + itemMatches.length + '</strong> 个条目（共 ' + totalOccurrences + ' 处）。多个关键词请用空格分隔。</p>' +
        '</header>' +
        '<div class="filter-row" role="group" aria-label="领域筛选">' +
          scopeChip('all', '全部领域') +
          DATA.map(function (domain) { return scopeChip(domain.id, shortTitle(domain)); }).join('') +
        '</div>' +
        (empty ? emptyStateMarkup(query) : titleSection + itemSection) +
        siteFooterMarkup() +
      '</div>';

    setPageTitle('搜索“' + query + '” · Skills 硬技能体系');
  }

  function catalogSwitcherMarkup(activeStatus) {
    var counts = progressStats('all');
    return '<nav class="catalog-tabs" aria-label="学习目录">' +
      '<a class="catalog-tab' + (activeStatus === 'learning' ? ' is-active' : '') + '" href="#/learning" data-catalog-status="learning">' +
        '<i class="tri-dot-learning" aria-hidden="true"></i>在学目录<span data-status-count="learning">' + counts.learning.toLocaleString('zh-CN') + '</span>' +
      '</a>' +
      '<a class="catalog-tab' + (activeStatus === 'done' ? ' is-active' : '') + '" href="#/done" data-catalog-status="done">' +
        '<i class="tri-dot-done" aria-hidden="true"></i>已学目录<span data-status-count="done">' + counts.done.toLocaleString('zh-CN') + '</span>' +
      '</a>' +
    '</nav>';
  }

  function buildStatusCatalog(status) {
    var seen = new Set();
    var groups = [];

    DATA.forEach(function (domain) {
      var buckets = [];
      var domainCount = 0;

      domain.sections.forEach(function (section, sectionIndex) {
        var items = [];
        section.groups.forEach(function (group) {
          group.blocks.forEach(function (block) {
            block.items.forEach(function (item) {
              var key = normalizeKey(item);
              if (seen.has(key) || getStatus(key) !== status) return;
              seen.add(key);
              items.push(item);
            });
          });
        });

        if (items.length) {
          buckets.push({
            num: pad2(section.num || sectionIndex + 1),
            title: section.title,
            items: items
          });
          domainCount += items.length;
        }
      });

      var tableItems = [];
      domain.tables.forEach(function (table) {
        table.rows.forEach(function (row) {
          row.items.forEach(function (item) {
            var key = normalizeKey(item);
            if (seen.has(key) || getStatus(key) !== status) return;
            seen.add(key);
            tableItems.push(item);
          });
        });
      });

      if (tableItems.length) {
        buckets.push({ num: '总表', title: '分类总表', items: tableItems });
        domainCount += tableItems.length;
      }

      if (buckets.length) {
        groups.push({ domain: domain, modules: buckets, count: domainCount });
      }
    });

    return groups;
  }

  function catalogDomainMarkup(group) {
    var domain = group.domain;
    var modules = group.modules.map(function (module) {
      return '<section class="catalog-module">' +
        '<div class="catalog-module-head">' +
          '<span class="catalog-num">' + escapeHtml(module.num) + '</span>' +
          '<h3>' + escapeHtml(module.title) + '</h3>' +
          '<span class="group-count">' + module.items.length + ' 项</span>' +
        '</div>' +
        '<div class="chips">' + module.items.map(chipMarkup).join('') + '</div>' +
      '</section>';
    }).join('');

    return '<section class="catalog-domain domain-' + domain.id + '">' +
      '<div class="catalog-domain-head">' +
        '<span class="domain-mark" aria-hidden="true">' + domainMark(domain) + '</span>' +
        '<div class="catalog-domain-title"><h2>' + escapeHtml(domain.title) + '</h2><span>' + group.count + ' 项</span></div>' +
      '</div>' +
      '<div class="catalog-body">' + modules + '</div>' +
    '</section>';
  }

  function emptyCatalogMarkup(status) {
    var label = STATUS_LABELS[status];
    var other = status === 'learning' ? 'done' : 'learning';
    return '<div class="empty-state catalog-empty">' +
      '<div class="empty-icon">' + (status === 'done' ? ICON.check : ICON.target) + '</div>' +
      '<h2>还没有「' + label + '」条目</h2>' +
      '<p>在任意条目详情中将它标记为「' + label + '」，这里就会显示。你也可以先浏览体系或使用搜索。</p>' +
      '<div class="empty-suggestions"><a href="#/computer">浏览计算机体系</a><a href="#/mechanical">浏览机械体系</a><a href="#/' + other + '">查看' + STATUS_LABELS[other] + '目录</a></div>' +
    '</div>';
  }

  function renderStatusCatalog(status) {
    if (status !== 'learning' && status !== 'done') {
      renderNotFound();
      return;
    }

    var groups = buildStatusCatalog(status);
    var stats = progressStats('all');
    var title = STATUS_LABELS[status] + '目录';
    var description = status === 'learning'
      ? '这里汇总所有标记为「在学中」的条目，按条目首次出现的位置归类，跨领域条目只列一次。点击条目可以查看出现位置或修改状态。'
      : '这里汇总所有标记为「已学完」的条目，按条目首次出现的位置归类，跨领域条目只列一次。点击条目可以查看出现位置或修改状态。';
    var content = groups.length ? groups.map(catalogDomainMarkup).join('') : emptyCatalogMarkup(status);

    ui.main.innerHTML =
      '<div class="view catalog-view catalog-' + status + '">' +
        breadcrumbMarkup([
          { label: '总览', href: '#/' },
          { label: title }
        ]) +
        '<header class="page-head">' +
          '<p class="eyebrow">' + (status === 'learning' ? 'IN PROGRESS · CATALOG' : 'COMPLETED · CATALOG') + '</p>' +
          '<h1 class="page-title">' + title + '</h1>' +
          '<p class="page-desc">' + description + '</p>' +
          '<div class="meta-row">' +
            '<span class="meta-chip meta-chip-' + status + '"><strong>' + stats[status].toLocaleString('zh-CN') + '</strong> 项</span>' +
            '<span class="meta-chip">按首次出现位置归类</span>' +
          '</div>' +
        '</header>' +
        catalogSwitcherMarkup(status) +
        content +
        siteFooterMarkup() +
      '</div>';

    setPageTitle(title + ' · Skills 硬技能体系');
  }

  function pushHistoryItemHref(entry) {
    if (!entry.domainId || !entry.sectionId) return '#/';
    var href = '#/' + encodeURIComponent(entry.domainId) + '/section/' + encodeURIComponent(entry.sectionId);
    var params = [];
    if (entry.groupId) params.push('group=' + encodeURIComponent(entry.groupId));
    if (entry.itemName) params.push('item=' + encodeURIComponent(entry.itemName));
    if (params.length) href += '?' + params.join('&');
    return href;
  }

  function pushHistoryItemMarkup(entry) {
    var url = safeExternalUrl(entry.url);
    if (!url) return '';
    var learned = isPushHistoryLearned(entry);
    var title = entry.title || entry.url;
    var context = [entry.sectionTitle, entry.groupTitle].filter(Boolean).join(' · ');
    var learnedBadge = learned
      ? '<span class="push-history-status" title="' + escapeAttr(entry.learnedAt ? '已学完于 ' + formatPushHistoryTime(entry.learnedAt) : '已学完') + '">已学完</span>'
      : '';
    return '<article class="push-history-item">' +
      '<div class="push-history-top">' +
        '<span class="web-pick-kind">' + escapeHtml(entry.kind || '网页') + '</span>' +
        '<span class="push-history-date">首次推送 ' + escapeHtml(formatPushHistoryTime(entry.firstShownAt)) + '</span>' +
        learnedBadge +
      '</div>' +
      '<h2 class="push-history-title"><a href="' + escapeAttr(url) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(title) + '</a></h2>' +
      '<p class="push-history-context">' +
        '<a href="' + escapeAttr(pushHistoryItemHref(entry)) + '">' + escapeHtml(entry.itemName || entry.itemKey) + '</a>' +
        (context ? '<span>' + escapeHtml(context) + '</span>' : '') +
      '</p>' +
      (entry.preview ? '<p class="push-history-preview">' + escapeHtml(entry.preview) + '</p>' : '') +
      '<div class="push-history-foot">' +
        '<span class="web-pick-source">' + escapeHtml(entry.source || '网络资料') + '</span>' +
        '<div class="push-history-actions">' +
          (learned ? '' : '<button type="button" class="web-pick-learned" data-action="push-history-learn" data-push-item="' + escapeAttr(entry.itemKey) + '" data-push-url="' + escapeAttr(url) + '">' + ICON.check + '<span>已学完</span></button>') +
          '<a class="web-pick-more" href="' + escapeAttr(url) + '" target="_blank" rel="noopener noreferrer">阅读全文' + ICON.external + '</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function pushHistoryEmptyMarkup(filter) {
    var learned = filter === 'learned';
    return '<div class="empty-state catalog-empty">' +
      '<div class="empty-icon">' + ICON.search + '</div>' +
      '<h2>' + (learned ? '还没有已学完的推送' : '还没有推送记录') + '</h2>' +
      '<p>' + (learned ? '在推送卡片或本页点「已学完」后，对应内容会出现在这里。' : '打开任意模块页，按条目推送的网络讲解会记录在这里。') + '</p>' +
      '<div class="empty-suggestions"><a href="#/computer">浏览计算机体系</a><a href="#/mechanical">浏览机械体系</a></div>' +
    '</div>';
  }

  function renderPushHistory(route) {
    var filter = route.filter === 'learned' ? 'learned' : 'all';
    var allCount = pushHistory.length;
    var learnedCount = pushHistoryLearnedCount();
    var entries = pushHistory.filter(function (entry) {
      return safeExternalUrl(entry.url) && (filter !== 'learned' || isPushHistoryLearned(entry));
    }).sort(function (a, b) {
      return (b.firstShownAt || 0) - (a.firstShownAt || 0);
    });
    var content = entries.length
      ? '<div class="push-history-list">' + entries.map(pushHistoryItemMarkup).join('') + '</div>'
      : pushHistoryEmptyMarkup(filter);
    var title = '推送记录';

    ui.main.innerHTML =
      '<div class="view push-history-view">' +
        breadcrumbMarkup([
          { label: '总览', href: '#/' },
          { label: title }
        ]) +
        '<header class="page-head">' +
          '<p class="eyebrow">RECOMMENDATION HISTORY</p>' +
          '<h1 class="page-title">' + title + '</h1>' +
          '<p class="page-desc">查看曾经推送过的网络讲解；标记为已学完的内容会保留在这里。</p>' +
          '<div class="meta-row">' +
            '<span class="meta-chip"><strong>' + allCount.toLocaleString('zh-CN') + '</strong> 条推送</span>' +
            '<span class="meta-chip"><strong>' + learnedCount.toLocaleString('zh-CN') + '</strong> 条已学完</span>' +
          '</div>' +
        '</header>' +
        '<nav class="catalog-tabs" aria-label="推送记录筛选">' +
          '<a class="catalog-tab' + (filter === 'all' ? ' is-active' : '') + '" href="#/pushes">' +
            '<i class="tri-dot-push" aria-hidden="true"></i>全部<span data-push-history-count>' + allCount.toLocaleString('zh-CN') + '</span>' +
          '</a>' +
          '<a class="catalog-tab' + (filter === 'learned' ? ' is-active' : '') + '" href="#/pushes?filter=learned">' +
            '<i class="tri-dot-done" aria-hidden="true"></i>已学完<span data-push-history-learned-count>' + learnedCount.toLocaleString('zh-CN') + '</span>' +
          '</a>' +
        '</nav>' +
        content +
        siteFooterMarkup() +
      '</div>';

    setPageTitle(title + ' · Skills 硬技能体系');
  }

  function renderNotFound() {
    ui.main.innerHTML =
      '<div class="view">' +
        '<div class="empty-state">' +
          '<div class="empty-icon">' + ICON.search + '</div>' +
          '<h2>页面不存在</h2>' +
          '<p>这个地址没有对应的模块或条目。可以返回总览，或使用顶部搜索。</p>' +
          '<div class="empty-suggestions"><a href="#/">返回总览</a><a href="#/computer">计算机体系</a><a href="#/mechanical">机械体系</a></div>' +
        '</div>' +
        siteFooterMarkup() +
      '</div>';
    setPageTitle('页面不存在 · Skills 硬技能体系');
  }

  /* ---------- 路由 ---------- */

  function parseRoute() {
    var raw = location.hash && location.hash.length > 1 ? location.hash.slice(1) : '/';
    var queryIndex = raw.indexOf('?');
    var pathPart = queryIndex >= 0 ? raw.slice(0, queryIndex) : raw;
    var queryPart = queryIndex >= 0 ? raw.slice(queryIndex + 1) : '';
    var params = new URLSearchParams(queryPart);
    var parts = pathPart.split('/').filter(Boolean).map(decodePart);

    if (!parts.length) return { name: 'overview' };

    if (parts[0] === 'search') {
      var scope = params.get('scope');
      return {
        name: 'search',
        query: parts.slice(1).join('/'),
        scope: scope && domainsById.has(scope) ? scope : 'all'
      };
    }

    if (parts[0] === 'learning' || parts[0] === 'done') {
      if (parts.length !== 1) return { name: 'notfound' };
      return { name: 'status', status: parts[0] };
    }

    if (parts[0] === 'diary') {
      if (parts.length !== 1) return { name: 'notfound' };
      return { name: 'diary' };
    }

    if (parts[0] === 'pushes') {
      if (parts.length !== 1) return { name: 'notfound' };
      return { name: 'pushes', filter: params.get('filter') === 'learned' ? 'learned' : 'all' };
    }

    var domain = domainsById.get(parts[0]);
    if (!domain) return { name: 'notfound' };
    if (parts.length === 1) return { name: 'domain', domain: domain };

    if (parts[1] === 'section') {
      var section = domain.sections.find(function (item) { return item.id === parts[2]; });
      if (!section) return { name: 'notfound' };
      var groupId = params.get('group');
      var group = groupId ? section.groups.find(function (item) { return item.id === groupId; }) : null;
      return { name: 'section', domain: domain, section: section, group: group, item: params.get('item') || null };
    }

    if (parts[1] === 'tables') {
      if (parts[2]) {
        var table = domain.tables.find(function (item) { return item.id === parts[2]; });
        if (!table) return { name: 'notfound' };
        return { name: 'table', domain: domain, table: table, item: params.get('item') || null };
      }
      return { name: 'tables', domain: domain };
    }

    return { name: 'notfound' };
  }

  function revealRouteTarget(route) {
    var scope = ui.main;
    var target = null;

    if (route.name === 'section' && route.group) {
      scope = ui.main.querySelector('[data-group-id="' + cssEscape(route.group.id) + '"]') || ui.main;
    }
    if (route.name === 'table' && route.table) {
      scope = ui.main.querySelector('[data-table-id="' + cssEscape(route.table.id) + '"]') || ui.main;
    }

    if (route.item) {
      var wanted = normalizeKey(route.item);
      var chips = scope.querySelectorAll('.chip[data-item]');
      for (var i = 0; i < chips.length; i += 1) {
        if (normalizeKey(chips[i].getAttribute('data-item')) === wanted) {
          target = chips[i];
          break;
        }
      }
    }

    if (!target && route.group) {
      target = ui.main.querySelector('[data-group-id="' + cssEscape(route.group.id) + '"]');
    }
    if (!target && route.name === 'table' && route.table) {
      target = ui.main.querySelector('[data-table-id="' + cssEscape(route.table.id) + '"]');
    }

    if (!target) return;

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });

    if (target.classList.contains('chip')) {
      target.classList.remove('is-flash');
      void target.offsetWidth;
      target.classList.add('is-flash');
      window.setTimeout(function () {
        target.classList.remove('is-flash');
      }, 1900);
    }
  }

  function renderRoute(route) {
    switch (route.name) {
      case 'domain':
        renderDomain(route.domain);
        break;
      case 'section':
        renderSection(route.domain, route.section);
        break;
      case 'tables':
        renderTables(route.domain, null);
        break;
      case 'table':
        renderTables(route.domain, route.table);
        break;
      case 'search':
        renderSearch(route);
        break;
      case 'status':
        renderStatusCatalog(route.status);
        break;
      case 'diary':
        renderDiary();
        break;
      case 'pushes':
        renderPushHistory(route);
        break;
      case 'notfound':
        renderNotFound();
        break;
      default:
        renderOverview();
    }
  }

  function syncSearchInput(route) {
    if (route.name === 'search') {
      if (ui.searchInput.value !== route.query) ui.searchInput.value = route.query;
    } else {
      ui.searchInput.value = '';
    }
    updateSearchChrome();
  }

  function updateSearchChrome() {
    var hasValue = ui.searchInput.value.length > 0;
    ui.searchClear.hidden = !hasValue;
    ui.searchKbd.hidden = hasValue;
  }

  function handleRoute() {
    var route = parseRoute();

    if (route.name === 'search' && !route.query.trim()) {
      history.replaceState(null, '', '#/');
      route = { name: 'overview' };
    }

    state.route = route;
    state.searchScope = route.name === 'search' ? route.scope : 'all';

    var currentHash = location.hash && location.hash.length > 1 ? location.hash : '#/';
    if (route.name !== 'search') state.lastNonSearchHash = currentHash;

    closeNoteModal(false);
    closeCheckinModal(false);
    closeDrawer(false);
    closeMobileNav();

    syncSearchInput(route);
    updateNavActive(route);
    renderRoute(route);

    window.scrollTo({ top: 0, behavior: 'auto' });

    window.requestAnimationFrame(function () {
      updateNavChrome();
      var shouldReveal = (route.name === 'section' && (route.item || route.group)) || (route.name === 'table' && route.item);
      if (shouldReveal) revealRouteTarget(route);
      updateProgressUI();
    });
  }

  function navigate(hash, replace) {
    var target = hash || '#/';
    if (replace) {
      history.replaceState(null, '', target);
      handleRoute();
    } else if ((location.hash || '#/') === target) {
      handleRoute();
    } else {
      location.hash = target;
    }
  }

  function scheduleRoute() {
    if (routeFrame) return;
    routeFrame = window.requestAnimationFrame(function () {
      routeFrame = null;
      handleRoute();
    });
  }

  /* ---------- 事件 ---------- */

  function isTypingTarget(target) {
    if (!target || !(target instanceof HTMLElement)) return false;
    var tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function onSearchInput() {
    updateSearchChrome();
    window.clearTimeout(searchTimer);

    var rawValue = ui.searchInput.value;
    var query = rawValue.trim();

    if (!query) {
      if (state.route.name === 'search') navigate(state.lastNonSearchHash || '#/', true);
      return;
    }

    searchTimer = window.setTimeout(function () {
      var alreadySearching = state.route.name === 'search';
      var scopePart = alreadySearching && state.searchScope !== 'all' ? '?scope=' + state.searchScope : '';
      navigate('#/search/' + encodeURIComponent(rawValue) + scopePart, alreadySearching);
    }, 180);
  }

  function clearSearch() {
    window.clearTimeout(searchTimer);
    ui.searchInput.value = '';
    updateSearchChrome();
    if (state.route.name === 'search') navigate(state.lastNonSearchHash || '#/', true);
  }

  function onSearchKeyDown(event) {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key !== 'Enter') return;
    event.preventDefault();
    window.clearTimeout(searchTimer);
    var rawValue = ui.searchInput.value;
    if (!rawValue.trim()) return;
    var alreadySearching = state.route.name === 'search';
    var scopePart = alreadySearching && state.searchScope !== 'all' ? '?scope=' + state.searchScope : '';
    navigate('#/search/' + encodeURIComponent(rawValue) + scopePart, alreadySearching);
  }

  function onKeyDown(event) {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingTarget(event.target) && !isDrawerOpen() && !isCheckinOpen() && !isNoteModalOpen() && !isPlanModalOpen() && !document.body.classList.contains('sync-open') && !document.body.classList.contains('nav-open')) {
      event.preventDefault();
      ui.searchInput.focus();
      ui.searchInput.select();
      return;
    }

    if (event.key === 'Escape') {
      if (isNoteModalOpen()) {
        closeNoteModal(true);
        return;
      }
      if (isPlanModalOpen()) {
        closePlanModal(true);
        return;
      }
      if (isCheckinOpen()) {
        closeCheckinModal(true);
        return;
      }
      if (isDrawerOpen()) {
        closeDrawer(true);
        return;
      }
      if (document.body.classList.contains('nav-open')) {
        closeMobileNav();
        return;
      }
      if (ui.searchInput.value) {
        clearSearch();
        ui.searchInput.blur();
      }
    }
  }

  function onDrawerClick(event) {
    if (event.target.closest('[data-close-drawer]')) {
      closeDrawer(true);
      return;
    }
    var statusButton = event.target.closest('[data-set-status]');
    if (statusButton) {
      if (state.drawerKey) setStatus(state.drawerKey, statusButton.getAttribute('data-set-status'));
      return;
    }
    var copyButton = event.target.closest('[data-copy-item]');
    if (copyButton) {
      copyItemName(copyButton.getAttribute('data-copy-item'));
    }
  }

  function onMainClick(event) {
    var pushNext = event.target.closest('[data-action="push-next"]');
    if (pushNext) {
      event.preventDefault();
      if (!pushState || !pushState.results || !isCurrentSection(pushState.domain, pushState.section)) return;
      var nextUnseen = pushUnseenResults(pushState.target.key, pushState.results);
      if (!nextUnseen.length) return;
      replaceWebPicksSection(pushState.domain, pushState.section, webPicksLiveMarkup(pushState.domain, pushState.section, pushState.target, samplePushResults(nextUnseen, 3), pushState.mode));
      return;
    }

    var pushLearnedButton = event.target.closest('[data-action="push-learned"]');
    if (pushLearnedButton) {
      event.preventDefault();
      var pushCard = pushLearnedButton.closest('.web-pick-live');
      if (!pushCard || !pushState || !isCurrentSection(pushState.domain, pushState.section)) return;
      var pushItemKey = pushCard.getAttribute('data-push-item');
      var pushUrl = pushCard.getAttribute('data-push-url');
      if (!pushItemKey || !pushUrl || !pushState.target || pushItemKey !== pushState.target.key) return;
      markPushResultLearned(pushItemKey, pushUrl);
      var pushTarget = pushState.target;
      var pushDomain = pushState.domain;
      var pushSection = pushState.section;
      var unseenAfterLearn = pushUnseenResults(pushItemKey, pushState.results);
      if (unseenAfterLearn.length) {
        replaceWebPicksSection(pushDomain, pushSection, webPicksLiveMarkup(pushDomain, pushSection, pushTarget, samplePushResults(unseenAfterLearn, 3), pushState.mode));
        showToast('已学完这条，推送已刷新');
      } else {
        startPushCycle(pushDomain, pushSection, null, pushItemKey);
        showToast('这个条目的推送已学完，继续换一个');
      }
      return;
    }

    var pushHistoryLearn = event.target.closest('[data-action="push-history-learn"]');
    if (pushHistoryLearn) {
      event.preventDefault();
      var historyItemKey = pushHistoryLearn.getAttribute('data-push-item');
      var historyUrl = pushHistoryLearn.getAttribute('data-push-url');
      if (!historyItemKey || !historyUrl) return;
      markPushResultLearned(historyItemKey, historyUrl);
      if (state.route.name === 'pushes') {
        renderPushHistory(state.route);
      }
      showToast('已标记为「已学完」');
      return;
    }

    var pushRetry = event.target.closest('[data-action="push-retry"]');
    if (pushRetry) {
      event.preventDefault();
      if (state.route.name !== 'section') return;
      startSectionPush(state.route.domain, state.route.section, pushState && pushState.target ? pushState.target.key : null);
      return;
    }

    var pushReset = event.target.closest('[data-action="push-reset"]');
    if (pushReset) {
      event.preventDefault();
      if (state.route.name !== 'section') return;
      var resetDomain = state.route.domain;
      var resetSection = state.route.section;
      var clearedKeys = new Set();
      sectionItemList(resetDomain, resetSection).forEach(function (item) {
        pushLearned.delete(item.key);
        clearedKeys.add(item.key);
      });
      savePushLearned();
      var historyChanged = false;
      pushHistory.forEach(function (entry) {
        if (clearedKeys.has(entry.itemKey) && entry.learnedAt) {
          entry.learnedAt = null;
          historyChanged = true;
        }
      });
      if (historyChanged) savePushHistory();
      updatePushHistoryCountUI();
      startSectionPush(resetDomain, resetSection, null);
      showToast('本模块的网络推送已重新开始');
      return;
    }

    var chip = event.target.closest('.chip[data-item]');
    if (chip) {
      openItemDrawer(chip.getAttribute('data-item'), chip);
      return;
    }
    var result = event.target.closest('[data-open-item]');
    if (result) {
      openItemDrawer(result.getAttribute('data-open-item'), result);
      return;
    }
    var exportBackup = event.target.closest('[data-action="export-backup"]');
    if (exportBackup) {
      event.preventDefault();
      exportBackupData();
      return;
    }
    var importBackup = event.target.closest('[data-action="import-backup"]');
    if (importBackup) {
      event.preventDefault();
      triggerBackupImport();
      return;
    }
    var reset = event.target.closest('[data-action="reset-statuses"]');
    if (reset) {
      event.preventDefault();
      resetStatuses();
      return;
    }
    var togglePanel = event.target.closest('[data-action="toggle-diary-panel"]');
    if (togglePanel) {
      event.preventDefault();
      toggleDiaryPanel(togglePanel.getAttribute('data-panel'));
      return;
    }
    var pinNote = event.target.closest('[data-toggle-pin]');
    if (pinNote) {
      event.preventDefault();
      toggleDiaryNotePin(pinNote.getAttribute('data-toggle-pin'));
      return;
    }
    var planToday = event.target.closest('[data-action="plan-today"]');
    if (planToday) {
      event.preventDefault();
      setDiaryPlanDate(dateKey(new Date()));
      return;
    }
    var editPlanBlock = event.target.closest('[data-action="edit-plan-block"]');
    if (editPlanBlock) {
      event.preventDefault();
      beginPlanBlockEdit(editPlanBlock.getAttribute('data-plan-id'));
      return;
    }
    var deletePlanBlockButton = event.target.closest('[data-action="delete-plan-block"]');
    if (deletePlanBlockButton) {
      event.preventDefault();
      deletePlanBlock(deletePlanBlockButton.getAttribute('data-plan-id'));
      return;
    }
    var cancelPlanEdit = event.target.closest('[data-action="cancel-plan-edit"]');
    if (cancelPlanEdit) {
      event.preventDefault();
      cancelPlanBlockEdit();
      return;
    }
    var newPlan = event.target.closest('[data-action="new-plan"]');
    if (newPlan) {
      event.preventDefault();
      openPlanModal(newPlan);
      return;
    }
    var newNote = event.target.closest('[data-action="new-note"]');
    if (newNote) {
      event.preventDefault();
      openNewNote('', newNote);
      return;
    }
    var newNoteDate = event.target.closest('[data-new-note-date]');
    if (newNoteDate) {
      event.preventDefault();
      openNewNote(newNoteDate.getAttribute('data-new-note-date'), newNoteDate);
      return;
    }
    var editNote = event.target.closest('[data-edit-note]');
    if (editNote) {
      event.preventDefault();
      openEditNote(editNote.getAttribute('data-edit-note'), editNote);
      return;
    }
    var deleteNote = event.target.closest('[data-delete-note]');
    if (deleteNote) {
      event.preventDefault();
      deleteDiaryNoteById(deleteNote.getAttribute('data-delete-note'));
      return;
    }
    var download = event.target.closest('[data-download-file]');
    if (download) {
      event.preventDefault();
      downloadDiaryFile(download.getAttribute('data-download-file'));
      return;
    }
    var clearDiaryFilters = event.target.closest('[data-action="clear-diary-filters"]');
    if (clearDiaryFilters) {
      event.preventDefault();
      state.diaryFilters = { date: '', module: 'all', group: '' };
      if (state.route.name === 'diary') renderDiary();
    }
  }

  function onMainSubmit(event) {
    var form = event.target.closest('[data-plan-form]');
    if (!form) return;
    event.preventDefault();
    submitPlanForm(form);
  }

  function onMainChange(event) {
    if (event.target && event.target.id === 'diaryPlanDate') {
      setDiaryPlanDate(event.target.value || '');
    } else if (event.target && event.target.getAttribute && event.target.getAttribute('data-plan-toggle')) {
      togglePlanBlock(event.target.getAttribute('data-plan-toggle'));
    } else if (event.target && event.target.id === 'diaryFilterDate') {
      state.diaryFilters.date = event.target.value || '';
      if (state.route.name === 'diary') renderDiary();
    } else if (event.target && event.target.id === 'diaryFilterModule') {
      state.diaryFilters.module = event.target.value || 'all';
      state.diaryFilters.group = '';
      if (state.route.name === 'diary') renderDiary();
    } else if (event.target && event.target.id === 'diaryFilterGroup') {
      state.diaryFilters.group = event.target.value || '';
      if (state.route.name === 'diary') renderDiary();
    }
  }

  function bindEvents() {
    window.addEventListener('skills-toast', function (event) {
      if (event && event.detail && event.detail.message) showToast(event.detail.message);
    });
    window.addEventListener('hashchange', scheduleRoute);
    window.addEventListener('popstate', scheduleRoute);
    window.addEventListener('resize', function () {
      if (window.innerWidth > 980) closeMobileNav();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (dateKey(new Date()) !== lastPlanDayKey) {
        handlePlanDayBoundary();
        scheduleMidnightPlanReconcile();
      }
    });

    ui.searchInput.addEventListener('compositionstart', function () { composing = true; });
    ui.searchInput.addEventListener('compositionend', function () {
      composing = false;
      onSearchInput();
    });
    ui.searchInput.addEventListener('input', function (event) {
      if (composing || event.isComposing) return;
      onSearchInput();
    });
    ui.searchInput.addEventListener('keydown', onSearchKeyDown);
    ui.searchClear.addEventListener('click', function () {
      clearSearch();
      ui.searchInput.focus();
    });

    ui.themeToggle.addEventListener('click', toggleTheme);
    ui.checkinBtn.addEventListener('click', openCheckinModal);
    ui.menuToggle.addEventListener('click', toggleMobileNav);
    ui.sidebarScrim.addEventListener('click', closeMobileNav);
    ui.sidebarNav.addEventListener('click', function (event) {
      if (event.target.closest('a') || event.target.closest('[data-action="open-sync"]')) closeMobileNav();
    });

    ui.main.addEventListener('click', onMainClick);
    ui.main.addEventListener('change', onMainChange);
    ui.main.addEventListener('submit', onMainSubmit);
    if (ui.backupInput) ui.backupInput.addEventListener('change', onBackupFileSelected);
    ui.drawer.addEventListener('click', onDrawerClick);
    ui.drawer.addEventListener('keydown', trapDrawerFocus);
    ui.drawerBackdrop.addEventListener('click', function () { closeDrawer(true); });

    ui.noteModal.addEventListener('click', onNoteModalClick);
    ui.noteModal.addEventListener('change', onNoteModalChange);
    ui.noteModal.addEventListener('submit', onNoteFormSubmit);
    ui.noteModal.addEventListener('keydown', trapNoteFocus);

    ui.planModal.addEventListener('click', onPlanModalClick);
    ui.planModal.addEventListener('submit', onPlanModalSubmit);
    ui.planModal.addEventListener('keydown', trapPlanFocus);

    ui.checkinModal.addEventListener('click', function (event) {
      if (event.target === ui.checkinModal) {
        closeCheckinModal(true);
        return;
      }
      onCheckinClick(event);
    });
    ui.checkinModal.addEventListener('keydown', trapCheckinFocus);

    document.addEventListener('keydown', onKeyDown);
  }

  /* ---------- 启动 ---------- */

  function init() {
    if (!DATA.length) {
      ui.main.innerHTML = '<div class="view"><div class="empty-state"><div class="empty-icon">' + ICON.search + '</div><h2>数据未加载</h2><p>请确认 data/computer.js 与 data/mechanical.js 已正确加载。</p></div></div>';
      updateThemeButton();
      return;
    }

    buildIndex();

    Array.from(statuses.keys()).forEach(function (key) {
      if (!itemIndex.has(key)) statuses.delete(key);
    });
    migrateLegacyNxStatus();

    try {
      if (!localStorage.getItem(STATUS_KEY)) {
        if (statuses.size) saveStatuses();
      }
      localStorage.removeItem(LEGACY_MASTERY_KEY);
    } catch (error) {
      /* ignore */
    }

    if (parseDateStrict(diaryLayout.planDate)) state.planDate = diaryLayout.planDate;
    buildSidebar();
    updatePushHistoryCountUI();
    updateThemeButton();
    reconcilePlanCheckins();
    updateCheckinButton();
    bindEvents();
    scheduleMidnightPlanReconcile();
    handleRoute();
    updateProgressUI();
    ensureDiaryLoaded().catch(function () {});
  }

  init();
  window.dispatchEvent(new Event('skills-app-ready'));
})();
