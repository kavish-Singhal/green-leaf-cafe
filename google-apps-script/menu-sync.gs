/**
 * GREEN LEAF CAFE - Google Sheet to cafe menu sync
 * =================================================
 * Runs inside the menu Google Sheet (Extensions > Apps Script).
 * Sends the full Menu tab to the `sync-menu` Supabase Edge Function.
 *
 * ONE-TIME SETUP
 *   1. In this Apps Script project open Project Settings > Script properties
 *      and add:
 *        SYNC_URL    = https://fyfyovuwuxufhbpqnhtm.supabase.co/functions/v1/sync-menu
 *        SYNC_SECRET = <the same value you set with: supabase secrets set MENU_SYNC_SECRET=...>
 *        SYNC_TAB    = Menu        (optional, default "Menu")
 *   2. Save (Ctrl+S), then run the function `setupMenuSync` once and allow
 *      the permissions it asks for.
 *   3. Reload the Sheet. A "Green Leaf Menu" menu appears with:
 *        - Sync menu now
 *        - Install automatic sync
 *        - Remove automatic sync
 *
 * After setup: edits push to the cafe menu within ~20 seconds, and a
 * 5-minute timer catches anything missed (imports, pasted rows, formulas).
 * The sheet stays the source of truth: do not rename the Menu tab without
 * updating SYNC_TAB.
 */

var DEFAULT_TAB = 'Menu'
var DEFAULTS = { titleRows: 1 }

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Green Leaf Menu')
    .addItem('Sync menu now', 'syncMenuNow')
    .addItem('Install automatic sync', 'setupMenuSync')
    .addItem('Remove automatic sync', 'removeMenuSync')
    .addToUi()
}

function config_() {
  var p = PropertiesService.getScriptProperties()
  var url = (p.getProperty('SYNC_URL') || '').trim()
  var secret = (p.getProperty('SYNC_SECRET') || '').trim()
  var tab = (p.getProperty('SYNC_TAB') || DEFAULT_TAB).trim()
  if (!url || !secret) {
    throw new Error('Set SYNC_URL and SYNC_SECRET in Project Settings > Script properties first.')
  }
  return { url: url, secret: secret, tab: tab }
}

function getMenuSheet_(tabName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet()
  return ss.getSheetByName(tabName) || ss.getActiveSheet()
}

/** Reads the Menu tab as displayed text (prices keep their formatting, e.g. "₹120"). */
function readRows_() {
  var cfg = config_()
  var sheet = getMenuSheet_(cfg.tab)
  var lastRow = sheet.getLastRow()
  if (lastRow < 1) return []
  var cols = Math.max(sheet.getLastColumn(), 9)
  if (cols > 40) cols = 40
  var values = sheet.getRange(1, 1, Math.min(lastRow, 3000), cols).getDisplayValues()
  while (values.length > 1 && values[values.length - 1].join('').trim() === '') values.pop()
  return values
}

/** Sends the sheet to Supabase. Throws with the server message on failure. */
function pushMenu_(opts) {
  opts = opts || {}
  var cfg = config_()
  var rows = readRows_()
  if (rows.length < 2) throw new Error('The "' + cfg.tab + '" tab has no menu rows below the header row.')
  var payload = { rows: rows }
  if (opts.mode) payload.mode = opts.mode

  var res = UrlFetchApp.fetch(cfg.url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-sync-secret': cfg.secret },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  })
  var status = res.getResponseCode()
  var text = res.getContentText()
  var data = null
  try { data = JSON.parse(text) } catch (e) { /* keep null */ }
  if (status >= 200 && status < 300 && data && data.ok) {
    PropertiesService.getScriptProperties().setProperty('LAST_SYNC_AT', String(Date.now()))
    return data
  }
  throw new Error((data && (data.error || data.message)) || ('Sync failed with HTTP ' + status + ': ' + text.slice(0, 200)))
}

/** Called by the edit/change triggers. One sync per ~25 seconds at most. */
function handleEdit() {
  throttledSync_()
}

function handleTimer() {
  var last = Number(PropertiesService.getScriptProperties().getProperty('LAST_SYNC_AT') || 0)
  if (Date.now() - last < 4 * 60 * 1000) return
  throttledSync_()
}

function throttledSync_() {
  var cache = CacheService.getScriptCache()
  if (cache.get('glc-sync-lock')) return
  cache.put('glc-sync-lock', '1', 25)
  try {
    pushMenu_({})
  } catch (e) {
    console.error('Green Leaf menu sync failed: ' + e.message)
  }
}

/** Manual sync from the Green Leaf Menu. */
function syncMenuNow() {
  var ui = SpreadsheetApp.getUi()
  try {
    var result = pushMenu_({})
    var extra = ''
    if (result.warningCount) {
      extra = '\n\n' + result.warningCount + ' warning(s):\n' + (result.warnings || []).join('\n')
    }
    ui.alert('Menu synced', result.message + extra, ui.ButtonSet.OK)
  } catch (e) {
    ui.alert('Sync failed', e.message, ui.ButtonSet.OK)
  }
}

/** Installs the edit + change + 5-minute timer triggers. Run once. */
function setupMenuSync() {
  var cfg = config_() // validates properties before touching triggers
  var ss = SpreadsheetApp.getActiveSpreadsheet()
  removeTriggers_()

  ScriptApp.newTrigger('handleEdit').forSpreadsheet(ss).onEdit().create()
  ScriptApp.newTrigger('handleEdit').forSpreadsheet(ss).onChange().create()
  ScriptApp.newTrigger('handleTimer').timeBased().everyMinutes(5).create()

  try {
    var result = pushMenu_({})
    ss.toast('Automatic sync installed. First sync: ' + result.message, 'Green Leaf Menu', 8)
  } catch (e) {
    SpreadsheetApp.getUi().alert('Triggers installed, but the first sync failed: ' + e.message)
  }
}

function removeMenuSync() {
  var removed = removeTriggers_()
  SpreadsheetApp.getUi().alert('Removed ' + removed + ' automatic sync trigger(s).')
}

function removeTriggers_() {
  var removed = 0
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var handler = t.getHandlerFunction()
    if (handler === 'handleEdit' || handler === 'handleTimer') {
      ScriptApp.deleteTrigger(t)
      removed++
    }
  })
  return removed
}
