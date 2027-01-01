/* ==========================================================================
   GitHub 学习数据同步
   - Token 只保存在当前浏览器，不进入备份和同步文件
   - 数据写入当前仓库的独立分支，避免触发 GitHub Pages 构建
   ========================================================================== */
(function () {
  'use strict';

  var TOKEN_KEY = 'github-sync-token';
  var META_KEY = 'github-sync-meta';
  var REPO = 'hanhong785/learning-memories';
  var DEFAULT_BRANCH = 'learning-sync';
  var STATE_PATH = 'learning-sync.json';
  var FILES_PREFIX = 'files/';
  var DIARY_DB = 'skills-diary-db';
  var HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  var SYNC_LOCAL_KEYS = [
    'skills-status-v1',
    'skills-checkin-v1',
    'skills-push-learned-v1',
    'skills-push-history-v1',
    'skills-daily-plans-v1',
    'skills-diary-layout-v1',
    'skills-nx-split-v1',
    'skills-music-playlist-v1',
    'skills-music-history-v1'
  ];
  var SYNC_FLASH_KEY = 'skills-sync-flash';

  var syncToken = readToken();
  var meta = readMeta();
  var syncTimer = null;
  var syncInFlight = null;
  var syncApplying = false;
  var connecting = false;
  var draftToken = '';
  var modal = null;
  var panel = null;
  var lastFocused = null;
  var appReady = false;
  var domReady = false;
  var dbPromise = null;
  var lastNotifiedError = '';

  function storageGet(key) {
    try { return localStorage.getItem(key); } catch (error) { return null; }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); return true; } catch (error) { return false; }
  }

  function storageRemove(key) {
    try { localStorage.removeItem(key); } catch (error) { /* ignore */ }
  }

  function readToken() {
    return storageGet(TOKEN_KEY) || '';
  }

  function saveToken(token) {
    syncToken = token || '';
    if (syncToken) storageSet(TOKEN_KEY, syncToken);
    else storageRemove(TOKEN_KEY);
  }

  function readMeta() {
    var fallback = {
      baseSha: '',
      dirty: false,
      dirtyAt: 0,
      conflict: false,
      lastSyncAt: 0,
      lastError: '',
      deviceId: '',
      changeSeq: 0,
      branch: ''
    };
    try {
      var raw = storageGet(META_KEY);
      if (!raw) return fallback;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return fallback;
      return {
        baseSha: typeof data.baseSha === 'string' ? data.baseSha : '',
        dirty: data.dirty === true,
        dirtyAt: Number(data.dirtyAt) || 0,
        conflict: data.conflict === true,
        lastSyncAt: Number(data.lastSyncAt) || 0,
        lastError: typeof data.lastError === 'string' ? data.lastError : '',
        deviceId: typeof data.deviceId === 'string' ? data.deviceId : '',
        changeSeq: Number(data.changeSeq) || 0,
        branch: typeof data.branch === 'string' ? data.branch : ''
      };
    } catch (error) {
      return fallback;
    }
  }

  function saveMeta() {
    storageSet(META_KEY, JSON.stringify(meta));
  }

  function getBranch() {
    var branch = String(meta.branch || '').trim();
    if (!branch || !/^[A-Za-z0-9._/-]+$/.test(branch) || /^\/|\/$/.test(branch)) {
      branch = DEFAULT_BRANCH;
    }
    return branch;
  }

  function getBranchPath() {
    return getBranch().split('/').map(encodeURIComponent).join('/');
  }

  function ensureDeviceId() {
    if (!meta.deviceId) {
      meta.deviceId = 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      saveMeta();
    }
    return meta.deviceId;
  }

  function notify(message) {
    if (!message) return;
    try {
      window.dispatchEvent(new CustomEvent('skills-toast', { detail: { message: message } }));
    } catch (error) {
      /* ignore */
    }
  }

  function notifyError(message) {
    if (!message || message === lastNotifiedError) return;
    lastNotifiedError = message;
    notify(message);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return HTML_ESCAPES[ch];
    });
  }

  function formatSyncTime(timestamp) {
    if (!timestamp) return '尚未同步';
    var date = new Date(timestamp);
    if (isNaN(date.getTime())) return '尚未同步';
    return date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0') + ' ' +
      String(date.getHours()).padStart(2, '0') + ':' +
      String(date.getMinutes()).padStart(2, '0');
  }

  function syncShortLabel() {
    if (!syncToken) return '未连接';
    if (meta.conflict) return '需确认';
    if (syncInFlight || connecting) return '同步中';
    if (meta.lastError) return '需处理';
    if (meta.dirty) return '待上传';
    return '已连接';
  }

  function syncStateClass() {
    if (!syncToken) return 'idle';
    if (meta.conflict) return 'warn';
    if (syncInFlight || connecting) return 'busy';
    if (meta.lastError) return 'error';
    if (meta.dirty) return 'pending';
    return 'ok';
  }

  function syncLabel() {
    if (!syncToken) return 'GitHub 同步';
    if (meta.conflict) return 'GitHub 同步 · 需确认';
    if (syncInFlight || connecting) return 'GitHub 同步 · 同步中';
    if (meta.lastError) return 'GitHub 同步 · 需处理';
    if (meta.dirty) return 'GitHub 同步 · 待上传';
    return 'GitHub 同步 · 已连接';
  }

  function updateLabels() {
    document.querySelectorAll('[data-sync-label]').forEach(function (element) {
      element.textContent = syncLabel();
    });
    document.querySelectorAll('[data-sync-short]').forEach(function (element) {
      element.textContent = syncShortLabel();
    });
    document.querySelectorAll('[data-action="open-sync"]').forEach(function (element) {
      element.setAttribute('data-sync-state', syncStateClass());
    });
  }

  /* ---------- 基础编码与 IndexedDB ---------- */

  function bytesToBase64(bytes) {
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)));
    }
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    var binary = atob(String(base64 || '').replace(/\s+/g, ''));
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function utf8ToBase64(text) {
    return bytesToBase64(new TextEncoder().encode(text));
  }

  function base64ToUtf8(base64) {
    return new TextDecoder('utf-8').decode(base64ToBytes(base64));
  }

  function base64ToBlob(base64, type) {
    return new Blob([base64ToBytes(base64)], { type: type || 'application/octet-stream' });
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || '');
        var comma = result.indexOf(',');
        if (comma === -1) {
          reject(new Error('附件编码失败'));
          return;
        }
        resolve(result.slice(comma + 1));
      };
      reader.onerror = function () {
        reject(reader.error || new Error('读取附件失败'));
      };
      reader.readAsDataURL(blob);
    });
  }

  function openDiaryDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) {
        reject(new Error('当前浏览器不支持 IndexedDB'));
        return;
      }
      var blocked = false;
      var request = window.indexedDB.open(DIARY_DB, 1);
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
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = function () {
        dbPromise = null;
        reject(request.error || new Error('无法打开日记数据库'));
      };
      request.onblocked = function () {
        blocked = true;
        dbPromise = null;
        reject(new Error('日记数据库被其他页面占用'));
      };
    });
    return dbPromise;
  }

  function getAllNotes() {
    return openDiaryDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction('notes', 'readonly').objectStore('notes').getAll();
        request.onsuccess = function () { resolve(request.result || []); };
        request.onerror = function () { reject(request.error || new Error('读取日记失败')); };
      });
    });
  }

  function getFileRecord(id) {
    return openDiaryDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction('files', 'readonly').objectStore('files').get(id);
        request.onsuccess = function () { resolve(request.result || null); };
        request.onerror = function () { reject(request.error || new Error('读取附件失败')); };
      });
    });
  }

  /* ---------- GitHub API ---------- */

  function api(method, path, body, token) {
    var headers = {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token
    };
    var options = { method: method, headers: headers, cache: 'no-store' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    return fetch('https://api.github.com' + path, options).then(function (response) {
      return response.text().then(function (text) {
        var data = null;
        if (text) {
          try { data = JSON.parse(text); } catch (error) { data = null; }
        }
        if (!response.ok) {
          var message = data && data.message ? data.message : ('HTTP ' + response.status);
          var error = new Error(message);
          error.status = response.status;
          throw error;
        }
        return data;
      });
    });
  }

  function validateToken(token) {
    return api('GET', '/repos/' + REPO, undefined, token).then(function (repo) {
      if (!repo) throw new Error('无法读取 GitHub 仓库');
      if (repo.permissions && repo.permissions.push === false) {
        throw new Error('Token 没有这个仓库的写入权限');
      }
      return repo;
    });
  }

  function fetchRemoteState() {
    var token = syncToken;
    var branch = getBranch();
    var base = '/repos/' + REPO;
    return api('GET', base + '/git/ref/heads/' + getBranchPath(), undefined, token).catch(function (error) {
      if (error.status === 404) return null;
      throw error;
    }).then(function (ref) {
      if (!ref) {
        return {
          exists: false,
          headSha: '',
          treeSha: '',
          entries: [],
          stateEntry: null,
          stateSha: '',
          state: null
        };
      }
      return api('GET', base + '/git/commits/' + ref.object.sha, undefined, token).then(function (commit) {
        return api('GET', base + '/git/trees/' + commit.tree.sha + '?recursive=1', undefined, token).then(function (tree) {
          var entries = (tree.tree || []).filter(function (entry) { return entry.type === 'blob'; });
          var stateEntry = entries.find(function (entry) { return entry.path === STATE_PATH; }) || null;
          if (!stateEntry) {
            return {
              exists: true,
              headSha: ref.object.sha,
              treeSha: commit.tree.sha,
              entries: entries,
              stateEntry: null,
              stateSha: '',
              state: null
            };
          }
          return api('GET', base + '/git/blobs/' + stateEntry.sha, undefined, token).then(function (blob) {
            var parsed = JSON.parse(base64ToUtf8(blob.content || ''));
            if (!parsed || parsed.app !== 'skills-sync') throw new Error('云端同步文件格式不正确');
            return {
              exists: true,
              headSha: ref.object.sha,
              treeSha: commit.tree.sha,
              entries: entries,
              stateEntry: stateEntry,
              stateSha: stateEntry.sha,
              state: parsed
            };
          });
        });
      });
    });
  }

  function filePath(id) {
    return FILES_PREFIX + encodeURIComponent(String(id));
  }

  function referencedFileIds(notes) {
    var seen = {};
    var ids = [];
    (notes || []).forEach(function (note) {
      (note && note.files || []).forEach(function (file) {
        if (!file || typeof file.id !== 'string' || !file.id || seen[file.id]) return;
        seen[file.id] = true;
        ids.push(file.id);
      });
    });
    return ids;
  }

  function collectSnapshot() {
    var local = {};
    SYNC_LOCAL_KEYS.forEach(function (key) {
      var value = storageGet(key);
      if (value !== null) local[key] = value;
    });
    return getAllNotes().then(function (notes) {
      return {
        app: 'skills-sync',
        version: 1,
        savedAt: Date.now(),
        deviceId: ensureDeviceId(),
        localStorage: local,
        diary: { notes: notes }
      };
    });
  }

  function uploadAttachment(id, token) {
    return getFileRecord(id).then(function (record) {
      if (!record || !record.blob) throw new Error('本机缺少日记附件：' + id);
      return blobToBase64(record.blob);
    }).then(function (base64) {
      return api('POST', '/repos/' + REPO + '/git/blobs', {
        content: base64,
        encoding: 'base64'
      }, token);
    });
  }

  function uploadSnapshot(snapshot, remote) {
    var token = syncToken;
    var base = '/repos/' + REPO;
    var remoteFiles = {};
    (remote.entries || []).forEach(function (entry) {
      if (entry.path.indexOf(FILES_PREFIX) === 0) remoteFiles[entry.path] = entry.sha;
    });
    var ids = referencedFileIds(snapshot.diary.notes);
    var uploaded = {};
    var chain = Promise.resolve();
    ids.forEach(function (id) {
      var path = filePath(id);
      if (remoteFiles[path]) return;
      chain = chain.then(function () {
        return uploadAttachment(id, token).then(function (blob) {
          uploaded[path] = blob.sha;
        });
      });
    });
    return chain.then(function () {
      var treeEntries = ids.map(function (id) {
        var path = filePath(id);
        return {
          path: path,
          mode: '100644',
          type: 'blob',
          sha: uploaded[path] || remoteFiles[path]
        };
      });
      var stateBase64 = utf8ToBase64(JSON.stringify(snapshot));
      return api('POST', base + '/git/blobs', {
        content: stateBase64,
        encoding: 'base64'
      }, token).then(function (stateBlob) {
        treeEntries.push({
          path: STATE_PATH,
          mode: '100644',
          type: 'blob',
          sha: stateBlob.sha
        });
        return api('POST', base + '/git/trees', { tree: treeEntries }, token).then(function (tree) {
          var commitBody = {
            message: 'Sync learning data' + (meta.deviceId ? ' from ' + meta.deviceId : ''),
            tree: tree.sha
          };
          if (remote.exists && remote.headSha) commitBody.parents = [remote.headSha];
          return api('POST', base + '/git/commits', commitBody, token).then(function (commit) {
            var update;
            if (remote.exists) {
              update = api('PATCH', base + '/git/refs/heads/' + getBranchPath(), {
                sha: commit.sha,
                force: false
              }, token);
            } else {
              update = api('POST', base + '/git/refs', {
                ref: 'refs/heads/' + getBranch(),
                sha: commit.sha
              }, token);
            }
            return update.then(function () {
              return {
                stateSha: stateBlob.sha,
                commitSha: commit.sha
              };
            }, function (error) {
              if (error.status === 422) {
                var conflict = new Error('云端同步记录已被其他设备更新');
                conflict.code = 'sync-conflict';
                throw conflict;
              }
              throw error;
            });
          });
        });
      });
    });
  }

  function buildDiaryFiles(remote) {
    var entriesByPath = {};
    (remote.entries || []).forEach(function (entry) {
      entriesByPath[entry.path] = entry.sha;
    });
    var notes = remote.state && remote.state.diary && Array.isArray(remote.state.diary.notes) ? remote.state.diary.notes : [];
    var ids = referencedFileIds(notes);
    var recordMap = {};
    var chain = Promise.resolve();
    ids.forEach(function (id) {
      chain = chain.then(function () {
        var path = filePath(id);
        var sha = entriesByPath[path];
        if (!sha) throw new Error('云端缺少日记附件：' + id);
        return api('GET', '/repos/' + REPO + '/git/blobs/' + sha, undefined, syncToken).then(function (blob) {
          var fileMeta = null;
          notes.forEach(function (note) {
            (note.files || []).forEach(function (file) {
              if (!fileMeta && file && file.id === id) fileMeta = file;
            });
          });
          if (!fileMeta) return;
          recordMap[id] = {
            id: id,
            name: fileMeta.name || id,
            type: fileMeta.type || 'application/octet-stream',
            size: Number(fileMeta.size) || 0,
            noteId: null,
            blob: base64ToBlob(blob.content || '', fileMeta.type)
          };
          notes.forEach(function (note) {
            (note.files || []).forEach(function (file) {
              if (file && file.id === id && !recordMap[id].noteId) recordMap[id].noteId = note.id;
            });
          });
        });
      });
    });
    return chain.then(function () {
      return { notes: notes, files: ids.map(function (id) { return recordMap[id]; }).filter(Boolean) };
    });
  }

  function applyRemoteState(remote) {
    if (!remote || !remote.state || remote.state.app !== 'skills-sync') {
      return Promise.reject(new Error('云端没有可下载的学习记录'));
    }
    return buildDiaryFiles(remote).then(function (diary) {
      return openDiaryDb().then(function (db) {
        return new Promise(function (resolve, reject) {
          var transaction = db.transaction(['notes', 'files'], 'readwrite');
          var notesStore = transaction.objectStore('notes');
          var filesStore = transaction.objectStore('files');
          notesStore.clear();
          filesStore.clear();
          diary.notes.forEach(function (note) { notesStore.put(note); });
          diary.files.forEach(function (file) { filesStore.put(file); });
          transaction.oncomplete = function () { resolve(); };
          transaction.onerror = function () { reject(transaction.error || new Error('写入日记同步数据失败')); };
          transaction.onabort = function () { reject(transaction.error || new Error('写入日记同步数据被中止')); };
        });
      }).then(function () {
        syncApplying = true;
        try {
          var stored = remote.state.localStorage && typeof remote.state.localStorage === 'object' ? remote.state.localStorage : {};
          SYNC_LOCAL_KEYS.forEach(function (key) {
            if (Object.prototype.hasOwnProperty.call(stored, key) && typeof stored[key] === 'string') {
              storageSet(key, stored[key]);
            } else {
              storageRemove(key);
            }
          });
        } finally {
          syncApplying = false;
        }
      });
    });
  }

  function forceUpload() {
    if (!syncToken || syncInFlight) return Promise.resolve();
    if (!window.confirm('上传本机会覆盖 GitHub 上现有的学习记录，确定继续吗？')) return Promise.resolve();
    var seqAtStart = Number(meta.changeSeq) || 0;
    syncInFlight = fetchRemoteState().then(function (remote) {
      return collectSnapshot().then(function (snapshot) {
        return uploadSnapshot(snapshot, remote);
      });
    }).then(function (result) {
      meta.baseSha = result.stateSha;
      meta.dirty = (Number(meta.changeSeq) || 0) !== seqAtStart;
      meta.conflict = false;
      meta.lastError = '';
      meta.lastSyncAt = Date.now();
      lastNotifiedError = '';
      saveMeta();
      if (meta.dirty) scheduleAutoSync();
      notify('已上传本机学习记录到 GitHub');
    }).catch(function (error) {
      meta.lastError = friendlyError(error);
      saveMeta();
      notify(meta.lastError);
    }).finally(function () {
      syncInFlight = null;
      updateLabels();
      if (isOpen()) renderModal();
    });
    updateLabels();
    if (isOpen()) renderModal();
    return syncInFlight;
  }

  function forceDownload() {
    if (!syncToken || syncInFlight) return Promise.resolve();
    if (!window.confirm('下载云端会覆盖本机学习记录，确定继续吗？')) return Promise.resolve();
    syncInFlight = fetchRemoteState().then(function (remote) {
      if (!remote.state) throw new Error('GitHub 上还没有可下载的学习记录');
      return applyRemoteState(remote).then(function () {
        meta.baseSha = remote.stateSha;
        meta.dirty = false;
        meta.conflict = false;
        meta.lastError = '';
        meta.lastSyncAt = Date.now();
        saveMeta();
        try { sessionStorage.setItem(SYNC_FLASH_KEY, '已从 GitHub 下载最新学习记录'); } catch (error) { /* ignore */ }
        window.location.reload();
      });
    }).catch(function (error) {
      meta.lastError = friendlyError(error);
      saveMeta();
      notify(meta.lastError);
    }).finally(function () {
      syncInFlight = null;
      updateLabels();
      if (isOpen()) renderModal();
    });
    updateLabels();
    if (isOpen()) renderModal();
    return syncInFlight;
  }

  function friendlyError(error) {
    var status = error && error.status;
    var message = error && error.message ? error.message : '';
    if (status === 401) return 'GitHub Token 无效或已过期';
    if (status === 403) return 'GitHub 拒绝访问，请检查 Token 权限或频率限制';
    if (status === 404) return '找不到 GitHub 仓库或同步分支';
    if (!status && /failed to fetch|networkerror|load failed|fetch/i.test(message)) return '无法连接 GitHub，请检查网络';
    if (message) return message;
    return 'GitHub 同步失败';
  }

  /* ---------- 同步流程 ---------- */

  function markDirty() {
    if (syncApplying || !syncToken) return;
    meta.dirty = true;
    meta.dirtyAt = Date.now();
    meta.changeSeq = (Number(meta.changeSeq) || 0) + 1;
    saveMeta();
    updateLabels();
    if (isOpen()) renderModal();
    if (!meta.conflict) scheduleAutoSync();
  }

  function scheduleAutoSync() {
    if (!syncToken || meta.conflict || syncApplying) return;
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(function () {
      syncTimer = null;
      syncNow('auto');
    }, 1800);
  }

  function setConflict() {
    var wasConflict = meta.conflict;
    meta.conflict = true;
    meta.lastError = '';
    saveMeta();
    updateLabels();
    if (isOpen()) renderModal();
    if (!wasConflict) {
      notify('云端和本机都有新变化，请打开 GitHub 同步选择覆盖方向');
    }
  }

  function doSync(reason) {
    var seqAtStart = Number(meta.changeSeq) || 0;
    return fetchRemoteState().then(function (remote) {
      if (meta.lastError) {
        meta.lastError = '';
        lastNotifiedError = '';
        saveMeta();
        updateLabels();
      }
      if (!remote.state) {
        return collectSnapshot().then(function (snapshot) {
          return uploadSnapshot(snapshot, remote);
        }).then(function (result) {
          meta.baseSha = result.stateSha;
          meta.conflict = false;
          meta.lastError = '';
          meta.lastSyncAt = Date.now();
          if ((Number(meta.changeSeq) || 0) === seqAtStart) meta.dirty = false;
          saveMeta();
          if (reason === 'connect' || reason === 'manual') notify('已连接 GitHub 并上传本机学习记录');
          if (meta.dirty) scheduleAutoSync();
        });
      }

      if (!meta.baseSha) {
        setConflict();
        return;
      }

      if (remote.stateSha !== meta.baseSha) {
        if (meta.dirty || (Number(meta.changeSeq) || 0) !== seqAtStart) {
          setConflict();
          return;
        }
        return applyRemoteState(remote).then(function () {
          meta.baseSha = remote.stateSha;
          meta.dirty = false;
          meta.conflict = false;
          meta.lastError = '';
          meta.lastSyncAt = Date.now();
          saveMeta();
          try { sessionStorage.setItem(SYNC_FLASH_KEY, '已从 GitHub 下载最新学习记录'); } catch (error) { /* ignore */ }
          window.location.reload();
        });
      }

      if (meta.dirty) {
        return collectSnapshot().then(function (snapshot) {
          return uploadSnapshot(snapshot, remote);
        }).then(function (result) {
          meta.baseSha = result.stateSha;
          meta.dirty = (Number(meta.changeSeq) || 0) !== seqAtStart;
          meta.conflict = false;
          meta.lastError = '';
          meta.lastSyncAt = Date.now();
          saveMeta();
          if (meta.dirty) scheduleAutoSync();
        });
      }
    });
  }

  function syncNow(reason) {
    if (!syncToken) return Promise.resolve();
    if (syncInFlight) return syncInFlight;
    if (meta.conflict) {
      updateLabels();
      if (isOpen()) renderModal();
      if (reason === 'manual') notify('请先选择保留云端还是本机');
      return Promise.resolve();
    }
    syncInFlight = Promise.resolve().then(function () {
      return doSync(reason);
    }).catch(function (error) {
      if (error && error.code === 'sync-conflict') {
        setConflict();
        return;
      }
      meta.lastError = friendlyError(error);
      saveMeta();
      updateLabels();
      if (isOpen()) renderModal();
      if (reason === 'connect' || reason === 'manual') notify(meta.lastError);
      else notifyError(meta.lastError);
    }).finally(function () {
      syncInFlight = null;
      updateLabels();
      if (isOpen()) renderModal();
    });
    updateLabels();
    if (isOpen()) renderModal();
    return syncInFlight;
  }

  /* ---------- 弹窗 ---------- */

  function isOpen() {
    return Boolean(modal && modal.classList.contains('is-open'));
  }

  function openModal() {
    if (!modal || !panel) return;
    lastFocused = document.activeElement;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('sync-open');
    renderModal();
    try { panel.focus({ preventScroll: true }); } catch (error) { panel.focus(); }
  }

  function closeModal(restoreFocus) {
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('sync-open');
    draftToken = '';
    if (restoreFocus !== false && lastFocused && document.contains(lastFocused) && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus({ preventScroll: true }); } catch (error) { lastFocused.focus(); }
    }
    lastFocused = null;
  }

  function tokenHelpMarkup() {
    return '<details class="sync-help">' +
      '<summary>如何创建 Token？</summary>' +
      '<ol>' +
        '<li>打开 GitHub 的 <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Fine-grained personal access tokens</a> 页面。</li>' +
        '<li>Token name 可填 <code>skills-learning-sync</code>；Resource owner 选 <code>hanhong785</code>。</li>' +
        '<li>Repository access 选 <strong>Only select repositories</strong>，只勾选 <code>learning-memories</code>。</li>' +
        '<li>Repository permissions 中把 <strong>Contents</strong> 设为 <strong>Read and write</strong>。</li>' +
        '<li>生成并复制 Token，粘贴到上面的输入框。每个浏览器首次都需要填写一次。</li>' +
      '</ol>' +
    '</details>';
  }

  function renderModal() {
    if (!panel) return;
    var connected = Boolean(syncToken);
    var busy = connecting || Boolean(syncInFlight);
    var statusClass = 'is-idle';
    var statusTitle = '尚未连接';
    var statusDetail = '填写 GitHub Token 后，学习记录会在后台自动同步。';
    if (connected) {
      if (busy) {
        statusClass = 'is-busy';
        statusTitle = connecting ? '正在连接 GitHub…' : '正在同步…';
        statusDetail = '正在读取或写入学习记录。';
      } else if (meta.conflict) {
        statusClass = 'is-warn';
        statusTitle = '需要选择保留方向';
        statusDetail = '云端和本机都有新变化。请选择使用云端覆盖本机，或上传本机覆盖云端。';
      } else if (meta.lastError) {
        statusClass = 'is-error';
        statusTitle = '同步失败';
        statusDetail = meta.lastError;
      } else if (meta.dirty) {
        statusClass = 'is-warn';
        statusTitle = '本机有尚未上传的更改';
        statusDetail = '稍后会自动重试，也可以点击“立即同步”。';
      } else {
        statusClass = 'is-ok';
        statusTitle = '已连接 GitHub';
        statusDetail = '本机记录与 GitHub 同步分支一致。';
      }
    }

    var tokenField = '<label class="sync-field"><span>GitHub Token</span>' +
      '<input type="password" id="syncTokenInput" autocomplete="off" spellcheck="false" placeholder="github_pat_…" value="' + escapeHtml(draftToken) + '"></label>' +
      '<button type="button" class="btn btn-primary" data-sync-action="save-token"' + (busy ? ' disabled' : '') + '>' +
        (connected ? '保存 Token' : '保存并连接') +
      '</button>';

    var actions = '';
    if (connected) {
      actions =
        '<div class="sync-actions">' +
          (meta.conflict
            ? '<button type="button" class="btn btn-primary" data-sync-action="download"' + (busy ? ' disabled' : '') + '>使用云端（下载）</button>' +
              '<button type="button" class="btn" data-sync-action="upload"' + (busy ? ' disabled' : '') + '>使用本机（上传）</button>'
            : '<button type="button" class="btn btn-primary" data-sync-action="sync-now"' + (busy ? ' disabled' : '') + '>立即同步</button>' +
              '<button type="button" class="btn" data-sync-action="upload"' + (busy ? ' disabled' : '') + '>上传本机</button>' +
              '<button type="button" class="btn" data-sync-action="download"' + (busy ? ' disabled' : '') + '>下载云端</button>') +
        '</div>' +
        '<div class="sync-meta">' +
          '<span>同步位置：<code>hanhong785/learning-memories</code> · <code>' + escapeHtml(getBranch()) + '</code></span>' +
          '<span>上次同步：' + escapeHtml(formatSyncTime(meta.lastSyncAt)) + '</span>' +
        '</div>' +
        '<details class="sync-help sync-token-replace"><summary>更换 Token</summary>' + tokenField + '</details>' +
        '<button type="button" class="link-btn sync-disconnect" data-sync-action="disconnect"' + (busy ? ' disabled' : '') + '>断开同步</button>';
    } else {
      actions = '<div class="sync-actions">' + tokenField + '</div>';
    }

    panel.innerHTML =
      '<div class="sync-head">' +
        '<div class="sync-head-main">' +
          '<span class="sync-head-icon" aria-hidden="true">' +
            '<svg class="icon" viewBox="0 0 24 24"><path d="M7 18h9a4 4 0 001-7.87A5.5 5.5 0 006.6 8.2 4.5 4.5 0 007 18z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 11v5M9.6 13.4L12 11l2.4 2.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          '</span>' +
          '<div>' +
            '<p class="eyebrow">GITHUB SYNC</p>' +
            '<h2 id="syncTitle">学习记录同步</h2>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="icon-btn" data-sync-action="close" aria-label="关闭同步设置">' +
          '<svg class="icon" viewBox="0 0 24 24"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="sync-status ' + statusClass + '" aria-live="polite">' +
        '<strong>' + escapeHtml(statusTitle) + '</strong>' +
        '<span>' + escapeHtml(statusDetail) + '</span>' +
      '</div>' +
      actions +
      '<div class="sync-scope">' +
        '<strong>同步范围</strong>' +
        '<span>学习状态、打卡、推送记录、日记正文与置顶、日计划与布局、日记附件、音乐歌单/播放历史。音乐音频文件不同步。</span>' +
      '</div>' +
      '<div class="sync-warning">' +
        '<strong>公开数据提示</strong>' +
        '<span>当前同步分支属于公开仓库，日记正文和附件写入后会在 GitHub 上公开可见。Token 只保存在本机浏览器，不会写入仓库、备份文件或同步数据。</span>' +
      '</div>' +
      tokenHelpMarkup();

    if (connected) panel.classList.add('is-connected');
    else panel.classList.remove('is-connected');
  }

  function readTokenInput() {
    var input = panel ? panel.querySelector('#syncTokenInput') : null;
    return input ? input.value.trim() : '';
  }

  function saveTokenFromModal() {
    if (connecting || syncInFlight) return;
    var token = readTokenInput();
    draftToken = token;
    if (!token) {
      notify('请输入 GitHub Token');
      return;
    }
    connecting = true;
    renderModal();
    validateToken(token).then(function () {
      saveToken(token);
      draftToken = '';
      connecting = false;
      meta.lastError = '';
      saveMeta();
      renderModal();
      updateLabels();
      notify('Token 已保存，正在连接 GitHub');
      syncNow('connect');
    }).catch(function (error) {
      connecting = false;
      meta.lastError = friendlyError(error);
      saveMeta();
      renderModal();
      updateLabels();
      notify(meta.lastError);
    });
  }

  function disconnect() {
    if (syncInFlight || connecting) return;
    if (!window.confirm('确定断开 GitHub 同步吗？本机数据不会删除，云端分支也不会删除。')) return;
    window.clearTimeout(syncTimer);
    saveToken('');
    meta = readMeta();
    meta.baseSha = '';
    meta.dirty = false;
    meta.conflict = false;
    meta.lastError = '';
    meta.changeSeq = 0;
    saveMeta();
    draftToken = '';
    updateLabels();
    renderModal();
    notify('已断开 GitHub 同步');
  }

  function onModalAction(action) {
    if (action === 'close') {
      closeModal(true);
      return;
    }
    if (action === 'save-token') {
      saveTokenFromModal();
      return;
    }
    if (action === 'sync-now') {
      syncNow('manual');
      return;
    }
    if (action === 'upload') {
      forceUpload();
      return;
    }
    if (action === 'download') {
      forceDownload();
      return;
    }
    if (action === 'disconnect') {
      disconnect();
    }
  }

  function trapFocus(event) {
    if (!isOpen() || event.key !== 'Tab') return false;
    var focusable = Array.prototype.slice.call(panel.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function (element) {
      return element.offsetParent !== null;
    });
    if (!focusable.length) return true;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (focusable.indexOf(document.activeElement) === -1) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return true;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return true;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
      return true;
    }
    return false;
  }

  function onKeyDownCapture(event) {
    if (!isOpen()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeModal(true);
      return;
    }
    if (trapFocus(event)) event.stopImmediatePropagation();
  }

  function canAutoSync() {
    if (!syncToken || syncInFlight || meta.conflict || syncApplying || connecting) return false;
    if (isOpen()) return false;
    if (document.body.classList.contains('modal-open') || document.body.classList.contains('music-open') || document.body.classList.contains('drawer-open') || document.body.classList.contains('nav-open')) return false;
    var active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable)) return false;
    return true;
  }

  function onAppReady() {
    appReady = true;
    updateLabels();
    var flash = '';
    try {
      flash = sessionStorage.getItem(SYNC_FLASH_KEY) || '';
      if (flash) sessionStorage.removeItem(SYNC_FLASH_KEY);
    } catch (error) { /* ignore */ }
    if (flash) notify(flash);
    if (!syncToken) return;
    window.setTimeout(function () {
      if (!meta.conflict) syncNow('startup');
      else updateLabels();
    }, 600);
  }

  function onDataChanged(event) {
    var key = event && event.detail && event.detail.key;
    if (key && SYNC_LOCAL_KEYS.indexOf(key) === -1 && key !== 'skills-diary-db' && key !== 'skills-backup-restore') return;
    markDirty();
  }

  function bindModal() {
    modal = document.getElementById('syncModal');
    panel = document.getElementById('syncPanel');
    if (!modal || !panel) return;
  }

  function bindGlobalEvents() {
    window.addEventListener('skills-data-changed', onDataChanged);
    window.addEventListener('skills-app-ready', onAppReady);
    window.addEventListener('online', function () {
      if (syncToken && !meta.conflict) syncNow('online');
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (canAutoSync()) syncNow('visibility');
    });
  }

  function init() {
    domReady = true;
    bindModal();
    document.addEventListener('input', function (event) {
      if (event.target && event.target.id === 'syncTokenInput') draftToken = event.target.value;
    });
    document.addEventListener('click', function (event) {
      var openTrigger = event.target && event.target.closest ? event.target.closest('[data-action="open-sync"]') : null;
      if (openTrigger) {
        event.preventDefault();
        openModal();
        return;
      }
      if (!isOpen()) return;
      if (event.target === modal) {
        closeModal(true);
        return;
      }
      var actionButton = event.target && event.target.closest ? event.target.closest('[data-sync-action]') : null;
      if (actionButton) {
        event.preventDefault();
        onModalAction(actionButton.getAttribute('data-sync-action'));
      }
    });
    document.addEventListener('keydown', onKeyDownCapture, true);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindModal);
    if (document.readyState !== 'loading') bindModal();
    updateLabels();
  }

  window.SkillsSync = {
    open: openModal,
    close: closeModal,
    isOpen: isOpen,
    getLabel: syncLabel,
    getShortLabel: syncShortLabel,
    markDirty: markDirty
  };

  bindGlobalEvents();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
