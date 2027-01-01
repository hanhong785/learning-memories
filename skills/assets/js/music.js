(function () {
  'use strict';

  var STORAGE_ENABLED = 'skills-music-enabled';
  var STORAGE_PLAYLIST = 'skills-music-playlist-v1';
  var STORAGE_HISTORY = 'skills-music-history-v1';
  var STORAGE_VERSION = 'skills-music-storage-version';
  var STORAGE_VERSION_NOW = '2';
  var MUSIC_DB_NAME = 'skills-music-db';
  var HISTORY_LIMIT = 80;
  var HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  var CLOSE_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var PLAY_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  var PAUSE_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor"/></svg>';
  var NEXT_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5.5v13l9-6.5z" fill="currentColor"/><path d="M17 5.5v13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var MUSIC_IMPORT_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  var state = {
    ctx: null,
    master: null,
    analyser: null,
    audio: null,
    mediaSource: null,
    current: null,
    currentObjectUrl: null,
    queue: [],
    history: [],
    customTracks: [],
    playlistIds: [],
    autoUpdate: true,
    enabled: true,
    modalOpen: false,
    editorOpen: false,
    panelBuilt: false,
    lastFocus: null,
    uiTimer: null,
    visualizerFrame: null,
    fxFrame: null,
    fx: null,
    fxLastTime: 0,
    freqData: null,
    waveData: null,
    amplitude: 0,
    colors: null,
    visualizerCanvas: null,
    dbPromise: null,
    playToken: 0,
    switching: false,
    messageText: '',
    messageTimer: null,
    unavailable: false
  };

  var els = {
    toggle: document.getElementById('musicToggle'),
    modal: document.getElementById('musicModal'),
    panel: document.getElementById('musicPanel'),
    fxCanvas: document.getElementById('fxCanvas')
  };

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

  function shuffle(list) {
    var result = list.slice();
    for (var i = result.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = result[i];
      result[i] = result[j];
      result[j] = temp;
    }
    return result;
  }

  function formatDuration(seconds) {
    var value = Math.max(0, Math.floor(seconds || 0));
    var minutes = Math.floor(value / 60);
    var rest = value % 60;
    return (minutes < 10 ? '0' : '') + minutes + ':' + (rest < 10 ? '0' : '') + rest;
  }

  function formatClock(timestamp) {
    var date = new Date(timestamp);
    if (isNaN(date.getTime())) return '';
    var now = new Date();
    var clock = (date.getHours() < 10 ? '0' : '') + date.getHours() + ':' + (date.getMinutes() < 10 ? '0' : '') + date.getMinutes();
    if (date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate()) {
      return '今天 ' + clock;
    }
    return (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + clock;
  }

  function loadEnabled() {
    try {
      return localStorage.getItem(STORAGE_ENABLED) !== '0';
    } catch (error) {
      return true;
    }
  }

  function saveEnabled() {
    try {
      localStorage.setItem(STORAGE_ENABLED, state.enabled ? '1' : '0');
    } catch (error) {
      /* ignore */
    }
  }

  function normalizeTrack(track) {
    if (!track || typeof track.id !== 'string' || typeof track.name !== 'string' || !track.id) return null;
    return {
      id: track.id,
      name: track.name,
      duration: Number(track.duration) || 0,
      fileName: track.fileName || track.name,
      type: track.type || '',
      size: Number(track.size) || 0
    };
  }

  function loadPlaylistState() {
    var fallback = { customTracks: [], playlistIds: [], autoUpdate: true };
    try {
      var raw = localStorage.getItem(STORAGE_PLAYLIST);
      if (!raw) return fallback;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return fallback;
      var customTracks = Array.isArray(data.customTracks) ? data.customTracks.map(normalizeTrack).filter(Boolean) : [];
      var known = {};
      customTracks.forEach(function (track) { known[track.id] = true; });
      var playlistIds = Array.isArray(data.playlistIds) ? data.playlistIds.filter(function (id, index, list) {
        return typeof id === 'string' && known[id] && list.indexOf(id) === index;
      }) : [];
      return {
        customTracks: customTracks,
        playlistIds: playlistIds,
        autoUpdate: data.autoUpdate !== false
      };
    } catch (error) {
      return fallback;
    }
  }

  function notifySyncDataChanged(key) {
    try {
      window.dispatchEvent(new CustomEvent('skills-data-changed', { detail: { key: key } }));
    } catch (error) {
      /* ignore */
    }
  }

  function savePlaylistState() {
    try {
      localStorage.setItem(STORAGE_PLAYLIST, JSON.stringify({
        customTracks: state.customTracks,
        playlistIds: state.playlistIds,
        autoUpdate: state.autoUpdate
      }));
      notifySyncDataChanged(STORAGE_PLAYLIST);
    } catch (error) {
      /* ignore */
    }
  }

  function loadHistory() {
    try {
      var raw = localStorage.getItem(STORAGE_HISTORY);
      if (!raw) return [];
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.filter(function (entry) {
        return entry && typeof entry.id === 'string' && typeof entry.name === 'string' && typeof entry.playedAt === 'number';
      }).slice(0, HISTORY_LIMIT);
    } catch (error) {
      return [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(STORAGE_HISTORY, JSON.stringify(state.history.slice(0, HISTORY_LIMIT)));
      notifySyncDataChanged(STORAGE_HISTORY);
    } catch (error) {
      /* ignore */
    }
  }

  function openMusicDb() {
    if (!window.indexedDB) return Promise.reject(new Error('IndexedDB unavailable'));
    if (state.dbPromise) return state.dbPromise;
    state.dbPromise = new Promise(function (resolve, reject) {
      var request;
      try {
        request = window.indexedDB.open(MUSIC_DB_NAME, 1);
      } catch (error) {
        reject(error);
        return;
      }
      request.onupgradeneeded = function () {
        var db = request.result;
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () {
        state.dbPromise = null;
        reject(request.error || new Error('IndexedDB open failed'));
      };
      request.onblocked = function () {
        state.dbPromise = null;
        reject(new Error('IndexedDB blocked'));
      };
    });
    return state.dbPromise;
  }

  function dbGetFile(id) {
    return openMusicDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var request = db.transaction('files', 'readonly').objectStore('files').get(id);
        request.onsuccess = function () { resolve(request.result || null); };
        request.onerror = function () { reject(request.error || new Error('读取本地音乐失败')); };
      });
    });
  }

  function dbPutFile(id, blob) {
    return openMusicDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var transaction = db.transaction('files', 'readwrite');
        transaction.objectStore('files').put(blob, id);
        transaction.oncomplete = function () { resolve(); };
        transaction.onerror = function () { reject(transaction.error || new Error('保存本地音乐失败')); };
      });
    });
  }

  function dbDeleteFile(id) {
    return openMusicDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var transaction = db.transaction('files', 'readwrite');
          transaction.objectStore('files').delete(id);
          transaction.oncomplete = function () { resolve(); };
          transaction.onerror = function () { resolve(); };
        } catch (error) {
          resolve();
        }
      });
    }).catch(function () {});
  }

  function clearMusicDb() {
    return openMusicDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var transaction = db.transaction('files', 'readwrite');
          transaction.objectStore('files').clear();
          transaction.oncomplete = function () { resolve(); };
          transaction.onerror = function () { resolve(); };
          transaction.onabort = function () { resolve(); };
        } catch (error) {
          resolve();
        }
      });
    }).catch(function () {});
  }

  function readAudioDuration(blob) {
    return new Promise(function (resolve) {
      var url;
      var audio;
      var settled = false;
      function finish(value) {
        if (settled) return;
        settled = true;
        if (audio) {
          try { audio.removeAttribute('src'); audio.load(); } catch (error) { /* ignore */ }
        }
        if (url) {
          try { URL.revokeObjectURL(url); } catch (error) { /* ignore */ }
        }
        resolve(value);
      }
      try {
        url = URL.createObjectURL(blob);
        audio = new Audio();
        audio.preload = 'metadata';
        audio.addEventListener('loadedmetadata', function () { finish(Number.isFinite(audio.duration) ? audio.duration : 0); });
        audio.addEventListener('error', function () { finish(0); });
        audio.src = url;
        window.setTimeout(function () { finish(Number.isFinite(audio.duration) ? audio.duration : 0); }, 8000);
      } catch (error) {
        finish(0);
      }
    });
  }

  function findTrack(id) {
    for (var i = 0; i < state.customTracks.length; i += 1) {
      if (state.customTracks[i].id === id) return state.customTracks[i];
    }
    return null;
  }

  function libraryTracks() {
    return state.customTracks.slice();
  }

  function trackDuration(track) {
    return track ? Number(track.duration) || 0 : 0;
  }

  function getCurrentTrackId() {
    return state.current && state.current.track ? state.current.track.id : null;
  }

  function buildAutoQueue(avoidFirstId) {
    var ids = state.playlistIds.slice();
    if (!ids.length) return [];
    var list = shuffle(ids);
    if (avoidFirstId && list.length > 1 && list[0] === avoidFirstId) {
      var swap = 1 + Math.floor(Math.random() * (list.length - 1));
      var temp = list[0];
      list[0] = list[swap];
      list[swap] = temp;
    }
    return list;
  }

  function buildFixedQueue(currentId) {
    var ids = state.playlistIds.slice();
    if (!ids.length) return [];
    if (currentId) {
      var index = ids.indexOf(currentId);
      if (index >= 0) {
        if (ids.length === 1) return ids;
        return ids.slice(index + 1).concat(ids.slice(0, index));
      }
    }
    return ids;
  }

  function buildUpcomingQueue(currentId) {
    return state.autoUpdate ? buildAutoQueue(currentId) : buildFixedQueue(currentId);
  }

  function recordHistory(track) {
    state.history.unshift({
      id: track.id,
      name: track.name,
      playedAt: Date.now()
    });
    if (state.history.length > HISTORY_LIMIT) state.history.length = HISTORY_LIMIT;
    saveHistory();
  }

  function removeHistoryForTrack(id) {
    state.history = state.history.filter(function (entry) { return entry.id !== id; });
    saveHistory();
  }

  function showMusicMessage(text, duration) {
    state.messageText = text;
    var element = document.getElementById('musicEditorMessage');
    if (element) element.textContent = text || '';
    if (state.messageTimer) window.clearTimeout(state.messageTimer);
    state.messageTimer = null;
    if (text) {
      state.messageTimer = window.setTimeout(function () {
        state.messageText = '';
        var current = document.getElementById('musicEditorMessage');
        if (current) current.textContent = '';
        if (state.modalOpen) refreshAllUI();
      }, duration || 8000);
    }
    if (state.modalOpen) refreshAllUI();
  }

  function cleanFileName(name) {
    return String(name || '').replace(/\.[^.]+$/, '').trim() || String(name || '');
  }

  function isAudioFile(file) {
    var type = String(file && file.type || '').toLowerCase();
    if (type.indexOf('audio/') === 0) return true;
    return /\.(mp3|m4a|m4b|aac|wav|flac|ogg|oga|opus|wma)$/i.test(String(file && file.name || ''));
  }

  function ensureAudio() {
    if (state.ctx || state.unavailable) return state.ctx;
    var AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      state.unavailable = true;
      return null;
    }
    try {
      var ctx = new AudioCtor();
      var master = ctx.createGain();
      master.gain.value = 1;
      var analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.84;
      master.connect(analyser);
      analyser.connect(ctx.destination);

      var audio = new Audio();
      audio.preload = 'auto';
      audio.volume = 1;
      audio.addEventListener('ended', handleAudioEnded);
      audio.addEventListener('error', handleAudioError);
      audio.addEventListener('loadedmetadata', refreshAllUI);
      var mediaSource = ctx.createMediaElementSource(audio);
      mediaSource.connect(master);

      state.ctx = ctx;
      state.master = master;
      state.analyser = analyser;
      state.audio = audio;
      state.mediaSource = mediaSource;
      ctx.onstatechange = refreshAllUI;
      return ctx;
    } catch (error) {
      state.unavailable = true;
      return null;
    }
  }

  function pauseAudio() {
    if (state.audio) {
      try { state.audio.pause(); } catch (error) { /* ignore */ }
    }
  }

  function stopAudio() {
    pauseAudio();
    if (state.audio) {
      try {
        state.audio.removeAttribute('src');
        state.audio.load();
      } catch (error) { /* ignore */ }
    }
    if (state.currentObjectUrl) {
      try { URL.revokeObjectURL(state.currentObjectUrl); } catch (error) { /* ignore */ }
      state.currentObjectUrl = null;
    }
  }

  function handleAudioEnded() {
    if (state.switching || !state.current) return;
    if (state.current.objectUrl !== state.currentObjectUrl) return;
    nextTrack();
  }

  function handleAudioError() {
    if (state.switching || !state.current) return;
    if (state.current.objectUrl !== state.currentObjectUrl) return;
    handlePlaybackFailure(state.current.track, state.playToken, state.current, true, '无法播放本地音乐：' + state.current.track.name, null);
  }

  function loadTrackBlob(track) {
    if (!track) return Promise.resolve(null);
    return dbGetFile(track.id);
  }

  function removeTrackEverywhere(id) {
    state.playlistIds = state.playlistIds.filter(function (entry) { return entry !== id; });
    state.queue = state.queue.filter(function (entry) { return entry !== id; });
    state.customTracks = state.customTracks.filter(function (track) { return track.id !== id; });
    state.history = state.history.filter(function (entry) { return entry.id !== id; });
    savePlaylistState();
    saveHistory();
    dbDeleteFile(id);
  }

  function handlePlaybackFailure(track, token, previousCurrent, swapped, message, error) {
    if (token !== state.playToken) return;
    state.switching = false;
    if (error && error.name === 'NotAllowedError') {
      if (swapped) {
        stopAudio();
        state.current = null;
      } else {
        state.current = previousCurrent || null;
      }
      if (state.queue.indexOf(track.id) < 0) state.queue.unshift(track.id);
      showMusicMessage('浏览器需要一次点击才能播放，点播放按钮开始', 7000);
      refreshAllUI();
      return;
    }

    var previousAlive = previousCurrent && !swapped && state.current === previousCurrent;
    if (swapped) {
      stopAudio();
      state.current = null;
    } else {
      state.current = previousCurrent || null;
    }
    state.playToken += 1;
    removeTrackEverywhere(track.id);
    showMusicMessage(message + '，已从本地曲库移除', 9000);
    if (state.editorOpen) renderEditor();
    refreshAllUI();
    if (!previousAlive) {
      window.setTimeout(function () {
        if (!state.current) nextTrack();
      }, 250);
    }
  }

  function startLocalTrack(track) {
    if (!track || !state.ctx || !state.audio) return;
    if (state.ctx.state !== 'running') return;
    var token = ++state.playToken;
    state.switching = true;
    var previousCurrent = state.current;
    loadTrackBlob(track).then(function (blob) {
      if (token !== state.playToken) return;
      if (!blob) {
        handlePlaybackFailure(track, token, previousCurrent, false, '找不到本地音乐：' + track.name, null);
        return;
      }
      var url;
      try {
        url = URL.createObjectURL(blob);
      } catch (error) {
        handlePlaybackFailure(track, token, previousCurrent, false, '无法读取本地音乐：' + track.name, null);
        return;
      }
      var previousUrl = state.currentObjectUrl;
      state.currentObjectUrl = url;
      var audio = state.audio;
      var swapped = false;
      try {
        audio.pause();
        audio.src = url;
        audio.currentTime = 0;
        swapped = true;
      } catch (error) {
        handlePlaybackFailure(track, token, previousCurrent, false, '无法播放本地音乐：' + track.name, null);
        return;
      }
      if (previousUrl && previousUrl !== url) {
        try { URL.revokeObjectURL(previousUrl); } catch (error) { /* ignore */ }
      }
      var playPromise;
      try {
        playPromise = audio.play();
      } catch (error) {
        playPromise = Promise.reject(error);
      }
      Promise.resolve(playPromise).then(function () {
        if (token !== state.playToken) {
          if (state.currentObjectUrl === url) {
            try { audio.pause(); } catch (error) { /* ignore */ }
          }
          return;
        }
        state.current = { track: track, objectUrl: url };
        state.switching = false;
        if (!state.queue.length) state.queue = buildUpcomingQueue(track.id);
        recordHistory(track);
        refreshAllUI();
      }).catch(function (error) {
        if (token !== state.playToken) return;
        handlePlaybackFailure(track, token, previousCurrent, swapped, '无法播放本地音乐：' + track.name, error);
      });
    }).catch(function () {
      if (token !== state.playToken) return;
      handlePlaybackFailure(track, token, previousCurrent, false, '无法读取本地音乐：' + track.name, null);
    });
  }

  function nextTrack() {
    if (!state.ctx) return;
    if (!state.playlistIds.length) {
      state.playToken += 1;
      state.switching = false;
      stopAudio();
      state.current = null;
      state.queue = [];
      if (state.ctx.state === 'running') state.ctx.suspend().catch(function () {});
      refreshAllUI();
      return;
    }
    if (!state.queue.length) state.queue = buildUpcomingQueue(getCurrentTrackId());
    var guard = 0;
    while (state.queue.length && guard < state.playlistIds.length + 2) {
      var id = state.queue.shift();
      var track = findTrack(id);
      if (track) {
        startLocalTrack(track);
        return;
      }
      guard += 1;
    }
    state.current = null;
    state.switching = false;
    refreshAllUI();
  }

  function playTrackById(id) {
    var track = findTrack(id);
    if (!track) {
      showMusicMessage('这首本地音乐已不存在', 5000);
      return;
    }
    var index = state.queue.indexOf(id);
    if (index >= 0) state.queue.splice(index, 1);
    state.enabled = true;
    saveEnabled();
    ensureAudio();
    if (!state.ctx) return;
    if (state.ctx.state === 'running') {
      startLocalTrack(track);
      return;
    }
    state.ctx.resume().then(function () {
      if (state.ctx && state.ctx.state === 'running') startLocalTrack(track);
      refreshAllUI();
    }).catch(function () {});
  }

  function playNextFromUI() {
    if (!state.playlistIds.length) {
      showMusicMessage('歌单还空着，先在「编辑」里添加本地音乐', 5000);
      return;
    }
    state.enabled = true;
    saveEnabled();
    ensureAudio();
    if (!state.ctx) return;
    if (state.ctx.state === 'running') {
      nextTrack();
      return;
    }
    state.ctx.resume().then(function () {
      if (state.ctx && state.ctx.state === 'running') nextTrack();
      refreshAllUI();
    }).catch(function () {});
  }

  function togglePlayback() {
    if (state.unavailable) return;
    if (!state.ctx) {
      if (!state.playlistIds.length && !state.current) {
        showMusicMessage('歌单还空着，先在「编辑」里添加本地音乐', 5000);
        return;
      }
      state.enabled = true;
      saveEnabled();
      ensureAudio();
      if (!state.ctx) return;
    }

    if (state.ctx.state === 'running' && state.current && state.audio && !state.audio.paused) {
      state.enabled = false;
      saveEnabled();
      state.playToken += 1;
      state.switching = false;
      pauseAudio();
      state.ctx.suspend().then(refreshAllUI).catch(function () {});
      return;
    }

    if (state.ctx.state === 'running') {
      state.enabled = true;
      saveEnabled();
      if (state.current && state.audio) {
        if (state.audio.paused) state.audio.play().catch(function () {});
      } else if (state.playlistIds.length) {
        nextTrack();
      } else {
        showMusicMessage('歌单还空着，先在「编辑」里添加本地音乐', 5000);
      }
      refreshAllUI();
      return;
    }

    if (!state.playlistIds.length && !state.current) {
      showMusicMessage('歌单还空着，先在「编辑」里添加本地音乐', 5000);
      return;
    }
    state.enabled = true;
    saveEnabled();
    state.ctx.resume().then(function () {
      if (state.ctx && state.ctx.state === 'running') {
        if (state.current && state.audio) {
          state.audio.play().catch(function () {});
        } else if (state.playlistIds.length) {
          nextTrack();
        }
      }
      refreshAllUI();
    }).catch(function () {});
    refreshAllUI();
  }

  function startIfReady() {
    if (!state.enabled || !state.ctx) return;
    if (state.ctx.state !== 'running') return;
    if (state.current && state.audio) {
      if (state.audio.paused) state.audio.play().catch(function () {});
    } else if (state.playlistIds.length) {
      nextTrack();
    }
    refreshAllUI();
  }

  function attemptAutoplay() {
    if (!state.enabled) {
      refreshAllUI();
      return;
    }
    if (!state.playlistIds.length && !state.current) {
      refreshAllUI();
      return;
    }
    ensureAudio();
    if (!state.ctx) {
      refreshAllUI();
      return;
    }
    if (state.ctx.state === 'running') {
      startIfReady();
      return;
    }
    state.ctx.resume().then(startIfReady).catch(function () {
      refreshAllUI();
    });
    refreshAllUI();
  }

  function onFirstGesture() {
    if (!state.enabled || state.modalOpen) return;
    if (!state.playlistIds.length && !state.current) return;
    ensureAudio();
    if (!state.ctx) return;
    if (state.ctx.state !== 'running') {
      state.ctx.resume().then(startIfReady).catch(function () {});
    } else {
      startIfReady();
    }
  }

  function buildPanel() {
    if (state.panelBuilt || !els.panel) return;
    els.panel.innerHTML =
      '<div class="music-head">' +
        '<div>' +
          '<h2 id="musicTitle">音乐</h2>' +
        '</div>' +
        '<button type="button" class="icon-btn music-close" data-music-action="close" aria-label="关闭音乐面板">' + CLOSE_ICON + '</button>' +
      '</div>' +
      '<div class="music-main" id="musicMain">' +
        '<div class="music-now">' +
          '<canvas class="music-visualizer" id="musicVisualizer" aria-hidden="true"></canvas>' +
          '<div class="music-now-copy">' +
            '<span class="music-now-label" id="musicNowLabel">准备播放</span>' +
            '<h3 class="music-now-title" id="musicNowTitle" aria-live="polite">暂无本地音乐</h3>' +
            '<p class="music-now-sub"><span id="musicNowTime"></span></p>' +
          '</div>' +
          '<div class="music-progress" aria-hidden="true"><span class="music-progress-fill" id="musicProgressFill"></span></div>' +
          '<div class="music-controls">' +
            '<button type="button" class="music-play-btn" data-music-action="toggle" aria-label="播放">' + PLAY_ICON + '</button>' +
            '<button type="button" class="music-control-btn" data-music-action="next" aria-label="下一首">' + NEXT_ICON + '</button>' +
          '</div>' +
          '<p class="music-note" id="musicNote"></p>' +
        '</div>' +
        '<section class="music-section" aria-labelledby="musicPlaylistTitle">' +
          '<div class="music-section-head"><h3 id="musicPlaylistTitle">歌单</h3><div class="music-section-tools"><button type="button" class="music-edit-link" data-music-action="edit-playlist">编辑</button></div></div>' +
          '<div class="music-playlist" id="musicPlaylist"></div>' +
        '</section>' +
        '<section class="music-section" aria-labelledby="musicHistoryTitle">' +
          '<div class="music-section-head"><h3 id="musicHistoryTitle">播放历史</h3><span id="musicHistoryMeta"></span></div>' +
          '<div class="music-history" id="musicHistory"></div>' +
        '</section>' +
      '</div>' +
      '<div class="music-editor" id="musicEditor" hidden></div>';
    state.panelBuilt = true;
    els.panel.addEventListener('click', onPanelClick);
    els.panel.addEventListener('change', onPanelChange);
  }

  function onPanelChange(event) {
    if (event.target && event.target.id === 'musicFileInput') {
      importAudioFiles(event.target.files);
      return;
    }
    if (event.target && event.target.id === 'musicAutoUpdate') {
      state.autoUpdate = !!event.target.checked;
      savePlaylistState();
      state.queue = buildUpcomingQueue(getCurrentTrackId());
      showMusicMessage(state.autoUpdate ? '已开启自动更新歌单' : '已改为手动歌单顺序', 5000);
      if (!state.current) attemptAutoplay();
    }
  }

  function onPanelClick(event) {
    var actionElement = event.target.closest('[data-music-action]');
    var action = actionElement ? actionElement.getAttribute('data-music-action') : '';
    if (!action && event.target.closest('[data-music-track]')) {
      actionElement = event.target.closest('[data-music-track]');
      action = 'play-track';
    }
    if (!action) return;
    if (action === 'toggle') {
      event.preventDefault();
      togglePlayback();
    } else if (action === 'next') {
      event.preventDefault();
      playNextFromUI();
    } else if (action === 'play-track') {
      event.preventDefault();
      var id = actionElement.getAttribute('data-music-track') || actionElement.getAttribute('data-track-id');
      if (id) playTrackById(id);
    } else if (action === 'close') {
      event.preventDefault();
      closeModal();
    } else if (action === 'edit-playlist') {
      event.preventDefault();
      openEditor();
    } else if (action === 'close-editor') {
      event.preventDefault();
      closeEditor();
    } else if (action === 'import-audio') {
      event.preventDefault();
      var input = document.getElementById('musicFileInput');
      if (input) input.click();
    } else if (action === 'move-playlist-up' || action === 'move-playlist-down' || action === 'remove-playlist' || action === 'add-playlist') {
      event.preventDefault();
      var trackId = actionElement.getAttribute('data-track-id');
      if (!trackId) return;
      if (action === 'move-playlist-up') movePlaylistItem(trackId, -1);
      else if (action === 'move-playlist-down') movePlaylistItem(trackId, 1);
      else if (action === 'remove-playlist') removePlaylistItem(trackId);
      else addPlaylistItem(trackId);
    } else if (action === 'delete-library') {
      event.preventDefault();
      var deleteId = actionElement.getAttribute('data-track-id');
      if (deleteId) deleteLibraryTrack(deleteId);
    }
  }

  function modalClick(event) {
    if (event.target === els.modal) closeModal();
  }

  function focusableElements() {
    if (!els.panel) return [];
    return Array.prototype.slice.call(els.panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter(function (element) { return !element.disabled && element.offsetParent !== null; });
  }

  function trapFocus(event) {
    var elements = focusableElements();
    if (!elements.length) {
      event.preventDefault();
      if (els.panel) els.panel.focus();
      return;
    }
    var first = elements[0];
    var last = elements[elements.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first || !els.panel.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeyDownCapture(event) {
    if (!state.modalOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeModal();
      return;
    }
    if (event.key === 'Tab') {
      trapFocus(event);
    }
    event.stopPropagation();
  }

  function openModal() {
    if (!els.modal) return;
    buildPanel();
    if (state.editorOpen) setEditorView(false);
    state.lastFocus = document.activeElement;
    state.modalOpen = true;
    els.modal.classList.add('is-open');
    els.modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('music-open');
    if (els.toggle) els.toggle.setAttribute('aria-expanded', 'true');
    refreshAllUI();
    resizeVisualizer();
    startVisualizer();
    attemptAutoplay();
    window.requestAnimationFrame(function () {
      if (els.panel) els.panel.focus({ preventScroll: true });
    });
  }

  function closeModal() {
    if (!state.modalOpen || !els.modal) return;
    state.modalOpen = false;
    if (state.editorOpen) setEditorView(false);
    els.modal.classList.remove('is-open');
    els.modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('music-open');
    if (els.toggle) els.toggle.setAttribute('aria-expanded', 'false');
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      state.lastFocus.focus({ preventScroll: true });
    }
    state.lastFocus = null;
  }

  function setEditorView(open) {
    state.editorOpen = open;
    var main = document.getElementById('musicMain');
    var editor = document.getElementById('musicEditor');
    if (main) main.hidden = open;
    if (editor) editor.hidden = !open;
  }

  function startAfterPlaylistEdit() {
    if (!state.current && state.enabled) attemptAutoplay();
  }

  function refreshNowPlaying() {
    if (!state.panelBuilt) return;
    var current = state.current;
    var audio = state.audio;
    var running = !!(state.ctx && state.ctx.state === 'running' && state.enabled && current && audio && !audio.paused);
    var title = document.getElementById('musicNowTitle');
    var label = document.getElementById('musicNowLabel');
    var time = document.getElementById('musicNowTime');
    var fill = document.getElementById('musicProgressFill');
    var note = document.getElementById('musicNote');
    var play = els.panel.querySelector('[data-music-action="toggle"]');
    if (!title || !label || !time || !fill || !note || !play) return;

    if (current) {
      var duration = audio && Number.isFinite(audio.duration) ? audio.duration : trackDuration(current.track);
      var total = Math.max(0.1, duration || 0.1);
      var elapsed = audio ? Math.max(0, Math.min(total, audio.currentTime || 0)) : 0;
      label.textContent = running ? '正在播放' : '已暂停';
      title.textContent = current.track.name;
      time.textContent = formatDuration(elapsed) + ' / ' + formatDuration(total);
      fill.style.width = Math.round((elapsed / total) * 100) + '%';
      play.innerHTML = running ? PAUSE_ICON : PLAY_ICON;
      play.setAttribute('aria-label', running ? '暂停' : '播放');
    } else {
      label.textContent = state.enabled ? '准备播放' : '已暂停';
      title.textContent = state.playlistIds.length ? '本地音乐' : '暂无本地音乐';
      time.textContent = '';
      fill.style.width = '0%';
      play.innerHTML = PLAY_ICON;
      play.setAttribute('aria-label', '播放');
    }

    var noteText = '';
    if (state.unavailable) {
      noteText = '当前浏览器不支持音频播放';
    } else if (state.messageText) {
      noteText = state.messageText;
    } else if (state.ctx && state.ctx.state !== 'running' && state.enabled && state.playlistIds.length) {
      noteText = '点击播放开始';
    }
    note.textContent = noteText;
    note.hidden = !noteText;

    updateTopbarState();
  }

  function refreshPlaylist() {
    if (!state.panelBuilt) return;
    var container = document.getElementById('musicPlaylist');
    if (!container) return;
    var items = state.queue.map(findTrack).filter(Boolean);
    if (!items.length) {
      container.innerHTML = '<p class="music-empty-line">' + (state.playlistIds.length ? '歌单正在更新…' : '歌单为空') + '</p>';
      return;
    }
    container.innerHTML = items.map(function (track, index) {
      return '<button type="button" class="music-track-row" data-music-action="play-track" data-music-track="' + escapeAttr(track.id) + '" aria-label="播放 ' + escapeAttr(track.name) + '">' +
        '<span class="music-track-index">' + pad2(index + 1) + '</span>' +
        '<span class="music-track-name">' + escapeHtml(track.name) + '</span>' +
        '<span class="music-track-time">' + formatDuration(trackDuration(track)) + '</span>' +
      '</button>';
    }).join('');
  }

  function refreshHistoryList() {
    if (!state.panelBuilt) return;
    var container = document.getElementById('musicHistory');
    var meta = document.getElementById('musicHistoryMeta');
    if (!container || !meta) return;
    meta.textContent = state.history.length ? '最近 ' + state.history.length + ' 首' : '';
    if (!state.history.length) {
      container.innerHTML = '<p class="music-empty-line">暂无播放历史</p>';
      return;
    }
    container.innerHTML = state.history.slice(0, 40).map(function (entry) {
      return '<button type="button" class="music-history-row" data-music-action="play-track" data-music-track="' + escapeAttr(entry.id) + '" aria-label="再次播放 ' + escapeAttr(entry.name) + '">' +
        '<span class="music-history-name">' + escapeHtml(entry.name) + '</span>' +
        '<time class="music-history-time">' + escapeHtml(formatClock(entry.playedAt)) + '</time>' +
      '</button>';
    }).join('');
  }

  function refreshAllUI() {
    updateTopbarState();
    if (!state.panelBuilt) return;
    refreshNowPlaying();
    refreshPlaylist();
    refreshHistoryList();
  }

  function updateTopbarState() {
    if (!els.toggle) return;
    var label = '音乐';
    var stateName = 'idle';
    if (state.unavailable) {
      stateName = 'unavailable';
      label = '音乐不可用';
    } else if (!state.playlistIds.length && !state.current) {
      stateName = 'idle';
      label = '音乐';
    } else if (state.ctx && state.ctx.state === 'running' && state.current && state.audio && !state.audio.paused) {
      stateName = 'playing';
      label = '音乐 · 正在播放：' + state.current.track.name;
    } else if (!state.enabled) {
      stateName = 'paused';
      label = '音乐 · 已暂停';
    } else if (state.ctx && state.ctx.state !== 'running') {
      stateName = 'waiting';
      label = '音乐 · 点击播放';
    } else if (!state.current) {
      stateName = 'waiting';
      label = '音乐 · 点击播放';
    } else {
      stateName = 'paused';
      label = '音乐 · 已暂停';
    }
    els.toggle.setAttribute('data-music-state', stateName);
    els.toggle.setAttribute('aria-label', label);
    els.toggle.setAttribute('title', label);
    if (state.unavailable) els.toggle.disabled = true;
  }

  function renderEditor() {
    var editor = document.getElementById('musicEditor');
    if (!editor) return;
    var currentTracks = state.playlistIds.map(findTrack).filter(Boolean);
    var currentSet = {};
    state.playlistIds.forEach(function (id) { currentSet[id] = true; });
    var available = libraryTracks().filter(function (track) { return !currentSet[track.id]; });
    var currentMarkup = currentTracks.length ? currentTracks.map(function (track, index) {
      return '<div class="music-editor-row">' +
        '<span class="music-editor-index">' + pad2(index + 1) + '</span>' +
        '<div class="music-editor-copy">' +
          '<strong>' + escapeHtml(track.name) + '</strong>' +
          '<span>本地 · ' + formatDuration(trackDuration(track)) + '</span>' +
        '</div>' +
        '<div class="music-editor-row-actions">' +
          '<button type="button" class="music-editor-mini" data-music-action="move-playlist-up" data-track-id="' + escapeAttr(track.id) + '" aria-label="上移 ' + escapeAttr(track.name) + '"' + (index === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="music-editor-mini" data-music-action="move-playlist-down" data-track-id="' + escapeAttr(track.id) + '" aria-label="下移 ' + escapeAttr(track.name) + '"' + (index === currentTracks.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" class="music-editor-mini music-editor-remove" data-music-action="remove-playlist" data-track-id="' + escapeAttr(track.id) + '" aria-label="从歌单移除 ' + escapeAttr(track.name) + '">×</button>' +
        '</div>' +
      '</div>';
    }).join('') : '<p class="music-empty-line">歌单为空，从下方添加曲目或导入本地音乐</p>';
    var availableMarkup = available.length ? available.map(function (track) {
      return '<div class="music-editor-row is-available">' +
        '<span class="music-editor-index">+</span>' +
        '<div class="music-editor-copy">' +
          '<strong>' + escapeHtml(track.name) + '</strong>' +
          '<span>本地 · ' + formatDuration(trackDuration(track)) + '</span>' +
        '</div>' +
        '<div class="music-editor-row-actions">' +
          '<button type="button" class="music-editor-add" data-music-action="add-playlist" data-track-id="' + escapeAttr(track.id) + '" aria-label="加入歌单 ' + escapeAttr(track.name) + '">加入</button>' +
          '<button type="button" class="music-editor-mini music-editor-remove" data-music-action="delete-library" data-track-id="' + escapeAttr(track.id) + '" aria-label="删除本地音乐 ' + escapeAttr(track.name) + '">×</button>' +
        '</div>' +
      '</div>';
    }).join('') : '<p class="music-empty-line">' + (state.customTracks.length ? '所有本地音乐都已在歌单中' : '还没有本地音乐') + '</p>';
    var note = state.messageText || '本地音乐只保存在当前浏览器。';

    editor.innerHTML =
      '<div class="music-editor-head">' +
        '<button type="button" class="icon-btn music-editor-back" data-music-action="close-editor" aria-label="返回音乐">←</button>' +
        '<div><h3>编辑歌单</h3></div>' +
      '</div>' +
      '<div class="music-editor-tools">' +
        '<button type="button" class="music-editor-import" data-music-action="import-audio">' + MUSIC_IMPORT_ICON + '<span>添加本地音乐</span></button>' +
        '<label class="music-auto-toggle"><input type="checkbox" id="musicAutoUpdate"' + (state.autoUpdate ? ' checked' : '') + '><span>自动更新歌单顺序</span></label>' +
      '</div>' +
      '<section class="music-editor-section">' +
        '<div class="music-section-head"><h3>当前歌单</h3><span>' + currentTracks.length + ' 首</span></div>' +
        '<div class="music-editor-list" id="musicEditorPlaylist">' + currentMarkup + '</div>' +
      '</section>' +
      '<section class="music-editor-section">' +
        '<div class="music-section-head"><h3>可添加曲目</h3><span>' + available.length + ' 首</span></div>' +
        '<div class="music-editor-list" id="musicEditorAvailable">' + availableMarkup + '</div>' +
      '</section>' +
      '<p class="music-note" id="musicEditorMessage">' + escapeHtml(note) + '</p>' +
      '<input type="file" id="musicFileInput" accept="audio/*,.mp3,.m4a,.m4b,.aac,.wav,.flac,.ogg,.oga,.opus,.wma" multiple hidden>';
  }

  function openEditor() {
    buildPanel();
    setEditorView(true);
    renderEditor();
    if (els.panel) els.panel.scrollTop = 0;
    window.requestAnimationFrame(function () {
      var back = document.querySelector('[data-music-action="close-editor"]');
      if (back) back.focus({ preventScroll: true });
    });
  }

  function closeEditor() {
    setEditorView(false);
    refreshAllUI();
    var edit = document.querySelector('[data-music-action="edit-playlist"]');
    if (edit) edit.focus({ preventScroll: true });
  }

  function movePlaylistItem(id, direction) {
    var index = state.playlistIds.indexOf(id);
    if (index < 0) return;
    var target = index + direction;
    if (target < 0 || target >= state.playlistIds.length) return;
    var temp = state.playlistIds[index];
    state.playlistIds[index] = state.playlistIds[target];
    state.playlistIds[target] = temp;
    if (state.autoUpdate) {
      state.autoUpdate = false;
      showMusicMessage('已切换为手动歌单顺序', 5000);
    }
    savePlaylistState();
    state.queue = buildUpcomingQueue(getCurrentTrackId());
    renderEditor();
    refreshAllUI();
  }

  function removePlaylistItem(id) {
    var index = state.playlistIds.indexOf(id);
    if (index < 0) return;
    state.playlistIds.splice(index, 1);
    state.queue = state.queue.filter(function (entry) { return entry !== id; });
    if (!state.queue.length) state.queue = buildUpcomingQueue(getCurrentTrackId());
    savePlaylistState();
    renderEditor();
    refreshAllUI();
  }

  function addPlaylistItem(id) {
    if (!findTrack(id) || state.playlistIds.indexOf(id) >= 0) return;
    state.playlistIds.push(id);
    savePlaylistState();
    state.queue = buildUpcomingQueue(getCurrentTrackId());
    renderEditor();
    refreshAllUI();
    startAfterPlaylistEdit();
  }

  function deleteLibraryTrack(id) {
    var track = findTrack(id);
    if (!track) return;
    if (!window.confirm('删除本地音乐「' + track.name + '」？已保存的音频文件也会一并移除。')) return;
    var index = state.playlistIds.indexOf(id);
    if (index >= 0) state.playlistIds.splice(index, 1);
    state.queue = state.queue.filter(function (entry) { return entry !== id; });
    state.customTracks = state.customTracks.filter(function (entry) { return entry.id !== id; });
    state.history = state.history.filter(function (entry) { return entry.id !== id; });
    dbDeleteFile(id);
    savePlaylistState();
    saveHistory();
    var wasCurrent = state.current && state.current.track && state.current.track.id === id;
    if (wasCurrent) {
      state.playToken += 1;
      state.switching = false;
      stopAudio();
      state.current = null;
    }
    showMusicMessage('已删除本地音乐：' + track.name, 5000);
    if (state.editorOpen) renderEditor();
    refreshAllUI();
    if (wasCurrent) {
      if (state.playlistIds.length && state.enabled) {
        window.setTimeout(function () { if (!state.current) nextTrack(); }, 200);
      } else if (state.ctx && state.ctx.state === 'running') {
        state.ctx.suspend().catch(function () {});
      }
    }
  }

  function importAudioFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []).filter(isAudioFile);
    if (!files.length) {
      showMusicMessage('没有可用的音频文件', 5000);
      return;
    }
    showMusicMessage('正在添加本地音乐…', 60000);
    var imported = 0;
    var failed = 0;
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        var id = 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
        return readAudioDuration(file).then(function (duration) {
          return dbPutFile(id, file).then(function () {
            state.customTracks.push({
              id: id,
              name: cleanFileName(file.name),
              duration: duration || 0,
              fileName: file.name,
              type: file.type || '',
              size: file.size || 0
            });
            state.playlistIds.push(id);
            imported += 1;
          });
        }).catch(function () {
          failed += 1;
        });
      });
    });
    chain.then(function () {
      savePlaylistState();
      state.queue = buildUpcomingQueue(getCurrentTrackId());
      if (state.modalOpen) {
        renderEditor();
        refreshAllUI();
      }
      var input = document.getElementById('musicFileInput');
      if (input) input.value = '';
      showMusicMessage('已添加 ' + imported + ' 首本地音乐' + (failed ? '，' + failed + ' 首失败' : ''), 7000);
      if (imported) startAfterPlaylistEdit();
    }).catch(function () {
      showMusicMessage('添加本地音乐失败，请重试', 7000);
    });
  }

  function initAmbient() {
    if (!els.fxCanvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      els.fxCanvas.style.display = 'none';
      return;
    }
    var visual = resizeCanvas(els.fxCanvas);
    if (!visual) return;
    state.fx = {
      canvas: els.fxCanvas,
      ctx: visual.ctx,
      width: visual.width,
      height: visual.height,
      dpr: visual.dpr,
      particles: []
    };
    for (var i = 0; i < 46; i += 1) {
      state.fx.particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.000045,
        vy: (Math.random() - 0.5) * 0.000045,
        r: 5 + Math.random() * 11,
        phase: Math.random() * Math.PI * 2
      });
    }
    state.fxFrame = window.requestAnimationFrame(drawAmbient);
  }

  function resizeCanvas(canvas) {
    if (!canvas) return null;
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    return { canvas: canvas, ctx: canvas.getContext('2d'), width: rect.width, height: rect.height, dpr: dpr };
  }

  function resizeVisualizer() {
    if (!state.modalOpen) return;
    var canvas = document.getElementById('musicVisualizer');
    if (!canvas) return;
    var visual = resizeCanvas(canvas);
    if (visual) state.visualizerCanvas = visual;
  }

  function themeColors() {
    if (state.colors) return state.colors;
    var root = getComputedStyle(document.documentElement);
    function read(name, fallback) {
      return (root.getPropertyValue(name) || '').trim() || fallback;
    }
    state.colors = {
      accent: read('--accent', '#2563eb'),
      accentInk: read('--accent-ink', '#1d4ed8'),
      done: read('--status-done', '#10b981'),
      faint: read('--faint', '#94a3b8'),
      surface: read('--surface', '#ffffff'),
      line: read('--line', '#dbe3ef')
    };
    return state.colors;
  }

  function getFrequencyData() {
    if (!state.analyser || !state.ctx || state.ctx.state !== 'running') return null;
    var length = state.analyser.frequencyBinCount;
    if (!state.freqData || state.freqData.length !== length) {
      state.freqData = new Uint8Array(length);
    }
    state.analyser.getByteFrequencyData(state.freqData);
    return state.freqData;
  }

  function getWaveformData() {
    if (!state.analyser || !state.ctx || state.ctx.state !== 'running') return null;
    var length = state.analyser.fftSize;
    if (!state.waveData || state.waveData.length !== length) {
      state.waveData = new Uint8Array(length);
    }
    state.analyser.getByteTimeDomainData(state.waveData);
    return state.waveData;
  }

  function startVisualizer() {
    if (state.visualizerFrame) return;
    function draw() {
      if (!state.modalOpen) {
        state.visualizerFrame = null;
        return;
      }
      var canvas = document.getElementById('musicVisualizer');
      if (!canvas) {
        state.visualizerFrame = null;
        return;
      }
      if (!state.visualizerCanvas || state.visualizerCanvas.canvas !== canvas) resizeVisualizer();
      var visual = state.visualizerCanvas;
      if (!visual) {
        state.visualizerFrame = window.requestAnimationFrame(draw);
        return;
      }
      var ctx = visual.ctx;
      var width = visual.width;
      var height = visual.height;
      ctx.setTransform(visual.dpr, 0, 0, visual.dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      var colors = themeColors();
      var data = getFrequencyData();
      var wave = getWaveformData();
      var bars = 36;
      var gap = 3;
      var barWidth = (width - gap * (bars - 1)) / bars;
      var maxHeight = height * 0.56;
      var now = performance.now() / 1000;
      for (var i = 0; i < bars; i += 1) {
        var value;
        if (data) {
          var from = Math.floor(Math.pow(i / bars, 1.7) * data.length * 0.62);
          var to = Math.max(from + 1, Math.floor(Math.pow((i + 1) / bars, 1.7) * data.length * 0.62));
          var peak = 0;
          for (var binIndex = from; binIndex < to && binIndex < data.length; binIndex += 1) {
            if (data[binIndex] > peak) peak = data[binIndex];
          }
          value = Math.pow(peak / 255, 0.72);
        } else {
          value = 0.16 + 0.12 * Math.sin(now * (1.3 + i * 0.04) + i * 0.7);
        }
        var h = Math.max(2, value * maxHeight);
        var x = i * (barWidth + gap);
        var y = height - h;
        ctx.globalAlpha = 0.35 + value * 0.55;
        ctx.fillStyle = i < bars / 2 ? colors.accent : colors.done;
        ctx.fillRect(x, y, barWidth, h);
      }
      var points = 96;
      ctx.beginPath();
      for (var point = 0; point < points; point += 1) {
        var index = Math.floor((point / (points - 1)) * ((wave ? wave.length : 1) - 1));
        var sample = wave ? (wave[index] - 128) / 128 : Math.sin(now * 1.7 + point * 0.19) * 0.22;
        var waveX = (point / (points - 1)) * width;
        var waveY = height * 0.38 - sample * height * 0.24;
        if (point === 0) ctx.moveTo(waveX, waveY);
        else ctx.lineTo(waveX, waveY);
      }
      ctx.globalAlpha = 0.52;
      ctx.strokeStyle = colors.accentInk;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.globalAlpha = 1;
      state.visualizerFrame = window.requestAnimationFrame(draw);
    }
    state.visualizerFrame = window.requestAnimationFrame(draw);
  }

  function updateAmplitude() {
    var data = getFrequencyData();
    if (!data) {
      state.amplitude += (0.08 - state.amplitude) * 0.04;
      return;
    }
    var sum = 0;
    var count = Math.min(80, data.length);
    for (var i = 0; i < count; i += 1) sum += data[i];
    var target = count ? sum / (count * 255) : 0;
    state.amplitude += (target - state.amplitude) * 0.12;
  }

  function resizeFx() {
    if (!state.fx || !els.fxCanvas) return;
    var visual = resizeCanvas(els.fxCanvas);
    if (!visual) return;
    state.fx.ctx = visual.ctx;
    state.fx.width = visual.width;
    state.fx.height = visual.height;
    state.fx.dpr = visual.dpr;
  }

  function drawAmbient(time) {
    if (!state.fx) return;
    // 高刷新率屏幕上最多按约 30 FPS 绘制，视觉观感接近，同时明显降低后台特效开销。
    if (time - state.fxLastTime < 32) {
      state.fxFrame = window.requestAnimationFrame(drawAmbient);
      return;
    }
    state.fxLastTime = time;
    updateAmplitude();
    var fx = state.fx;
    var ctx = fx.ctx;
    var width = fx.width;
    var height = fx.height;
    ctx.setTransform(fx.dpr, 0, 0, fx.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    var colors = themeColors();
    var t = time / 1000;
    var amplitude = state.amplitude;

    var glow = ctx.createRadialGradient(width * 0.78, height * 0.18, 0, width * 0.78, height * 0.18, Math.max(width, height) * 0.72);
    glow.addColorStop(0, colors.accent);
    glow.addColorStop(0.38, colors.accent);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.045 + amplitude * 0.12;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    var glow2 = ctx.createRadialGradient(width * 0.08, height * 0.82, 0, width * 0.08, height * 0.82, Math.max(width, height) * 0.62);
    glow2.addColorStop(0, colors.done);
    glow2.addColorStop(0.36, colors.done);
    glow2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.04 + amplitude * 0.1;
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, width, height);

    var particles = fx.particles;
    for (var i = 0; i < particles.length; i += 1) {
      var p = particles[i];
      p.x += p.vx * (1 + amplitude * 2.4);
      p.y += p.vy * (1 + amplitude * 2.4);
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;
      if (p.y < -0.05) p.y = 1.05;
      if (p.y > 1.05) p.y = -0.05;
    }
    for (var a = 0; a < particles.length; a += 1) {
      var pa = particles[a];
      var ax = pa.x * width;
      var ay = pa.y * height;
      for (var b = a + 1; b < particles.length; b += 1) {
        var pb = particles[b];
        var bx = pb.x * width;
        var by = pb.y * height;
        var dx = ax - bx;
        var dy = ay - by;
        var distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < 165) {
          ctx.globalAlpha = (1 - distance / 165) * (0.13 + amplitude * 0.25);
          ctx.strokeStyle = a % 3 === 0 ? colors.done : colors.accent;
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      }
      var radius = (pa.r * 0.12 + 0.7 + amplitude * 1.8) * (0.86 + 0.14 * Math.sin(t * 0.7 + pa.phase));
      ctx.globalAlpha = 0.22 + amplitude * 0.35;
      ctx.fillStyle = a % 4 === 0 ? colors.done : colors.accent;
      ctx.beginPath();
      ctx.arc(ax, ay, Math.max(0.4, radius), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    state.fxFrame = window.requestAnimationFrame(drawAmbient);
  }

  function resizeAll() {
    resizeFx();
    resizeVisualizer();
  }

  function startUiTicker() {
    if (state.uiTimer) return;
    state.uiTimer = window.setInterval(function () {
      if (state.modalOpen) refreshNowPlaying();
    }, 1000);
  }

  function prepareMusicData() {
    var version = null;
    try { version = localStorage.getItem(STORAGE_VERSION); } catch (error) { version = STORAGE_VERSION_NOW; }
    var work = Promise.resolve();
    var migrated = false;
    if (version !== STORAGE_VERSION_NOW) {
      migrated = true;
      try {
        localStorage.removeItem(STORAGE_HISTORY);
        localStorage.removeItem(STORAGE_PLAYLIST);
      } catch (error) { /* ignore */ }
      state.history = [];
      state.customTracks = [];
      state.playlistIds = [];
      state.autoUpdate = true;
      state.queue = [];
      work = clearMusicDb().then(function () {
        try { localStorage.setItem(STORAGE_VERSION, STORAGE_VERSION_NOW); } catch (error) { /* ignore */ }
      });
    }
    return work.then(function () {
      if (!migrated) {
        var playlist = loadPlaylistState();
        state.customTracks = playlist.customTracks;
        state.playlistIds = playlist.playlistIds;
        state.autoUpdate = playlist.autoUpdate;
        var storedHistory = loadHistory();
        state.history = storedHistory.filter(function (entry) {
          return !!findTrack(entry.id);
        });
        if (state.history.length !== storedHistory.length) saveHistory();
      }
      state.queue = buildUpcomingQueue(null);
    });
  }

  function init() {
    if (!els.toggle || !els.modal || !els.panel) return;
    state.enabled = loadEnabled();
    els.toggle.addEventListener('click', openModal);
    els.modal.addEventListener('click', modalClick);
    document.addEventListener('keydown', onKeyDownCapture, true);
    window.addEventListener('hashchange', function () {
      if (state.modalOpen) closeModal();
    });
    window.addEventListener('resize', resizeAll);
    document.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    document.addEventListener('keydown', onFirstGesture, { capture: true });
    document.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('orientationchange', function () {
      window.setTimeout(resizeAll, 250);
    });
    var themeObserver = new MutationObserver(function () {
      state.colors = null;
      if (state.modalOpen) refreshAllUI();
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    startUiTicker();
    initAmbient();
    prepareMusicData().then(function () {
      refreshAllUI();
      attemptAutoplay();
    }).catch(function () {
      refreshAllUI();
    });
  }

  window.SkillsMusic = {
    open: openModal,
    close: closeModal,
    play: togglePlayback,
    next: playNextFromUI,
    playTrack: playTrackById,
    getState: function () {
      return {
        enabled: state.enabled,
        playing: !!(state.ctx && state.ctx.state === 'running' && state.current && state.audio && !state.audio.paused),
        current: state.current && state.current.track ? {
          id: state.current.track.id,
          name: state.current.track.name,
          duration: trackDuration(state.current.track)
        } : null,
        queue: state.queue.slice(),
        playlist: state.playlistIds.slice(),
        autoUpdate: state.autoUpdate,
        library: state.customTracks.map(function (track) { return { id: track.id, name: track.name, duration: track.duration }; }),
        history: state.history.slice(0, 12),
        context: state.ctx ? state.ctx.state : null,
        editorOpen: state.editorOpen
      };
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
