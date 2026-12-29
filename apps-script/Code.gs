/**
 * Recettes : range la base et les photos de l'app dans le dossier « Recettes » de ton Drive.
 *
 * Avec le code familial : lire la base, l'enregistrer, ajouter une photo, lire une photo, mettre une photo
 * à la corbeille, déposer des articles pour Alexa et savoir s'ils ont été pris.
 * Avec le code de la maison : prendre ces articles, et rien d'autre.
 *
 * À lancer depuis l'éditeur : installer() une fois, changerCode() pour retirer un accès,
 * relierMaison() pour l'envoi à Alexa par Home Assistant.
 */
var SCRIPT_VERSION = 2;

// ---------- Installation (en premier : l'éditeur propose d'office la première fonction du fichier) ----------

/** Crée le dossier et le code familial, puis affiche le code. Peut être relancé sans rien perdre. */
function installer() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('CODE')) props.setProperty('CODE', newCode_());
  folder_('PHOTOS', 'photos', folder_('FOLDER', 'Recettes', null));
  console.log('Code familial : ' + props.getProperty('CODE'));
}

/** Coupe l'accès à tout le monde. Il faut ensuite renvoyer une invitation à la famille. */
function changerCode() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('CODE', newCode_());
  console.log('Nouveau code familial : ' + props.getProperty('CODE'));
}

/** Affiche un nouveau code pour Home Assistant. L'ancien ne marche plus. Les recettes lui restent fermées. */
function relierMaison() {
  var code = newCode_();
  PropertiesService.getScriptProperties().setProperty('CODE_MAISON', code);
  console.log('Code de la maison : ' + code);
}

function newCode_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

// ---------- Règles (testées dans tests/script.test.mjs, sans aucun appel à Google) ----------

var KEEP_TAKEN = 30 * 24 * 3600 * 1000;

function handle(req, env) {
  if (env.homeCode && req && req.code === env.homeCode) return handleHome_(req, env.list);
  if (!env.code || !req || req.code !== env.code) return refuse_('code');
  var store = env.store;
  switch (req.action) {
    case 'hello':
      return accept_({});

    case 'read': {
      var rev = store.rev();
      if (rev && req.rev === rev) return accept_({ rev: rev, same: true });
      return accept_({ rev: rev, data: rev ? store.read() : null });
    }

    case 'write':
      if (!isBase_(req.data)) return refuse_('invalid');
      return env.lock(function () {
        // Quelqu'un a enregistré entre-temps : l'app relit, fusionne et recommence.
        if (req.base !== store.rev()) return refuse_('conflict');
        return accept_({ rev: store.write(req.data) });
      });

    case 'photoAdd':
      if (!isPhotoId_(req.id) || typeof req.data !== 'string' || !req.data) return refuse_('invalid');
      // Un nouvel envoi après une réponse perdue ne crée pas de doublon.
      if (!store.photoHas(req.id)) store.photoAdd(req.id, req.data);
      return accept_({});

    case 'photoGet': {
      if (!isPhotoId_(req.id)) return refuse_('invalid');
      var data = store.photoGet(req.id);
      return data === null ? refuse_('missing') : accept_({ data: data });
    }

    case 'photoTrash':
      if (!isPhotoId_(req.id)) return refuse_('invalid');
      store.photoTrash(req.id);
      return accept_({});

    case 'listAdd': {
      if (!Array.isArray(req.items) || !req.items.length || req.items.length > 500 || !req.items.every(isArticle_)) return refuse_('invalid');
      if (!env.homeCode) return refuse_('home');
      var known = env.list.all(), added = {}, now = Date.now();
      req.items.forEach(function (item, i) {
        // Un nouvel envoi après une réponse perdue ne recommence pas un article déjà pris.
        if (!known[item.id]) added[item.id] = { text: item.text.trim(), at: now, n: i };
      });
      env.list.put(added);
      env.list.remove(Object.keys(known).filter(function (id) { return known[id].taken < now - KEEP_TAKEN; }));
      return accept_({});
    }

    case 'listState': {
      if (!isIds_(req.ids)) return refuse_('invalid');
      var all = env.list.all();
      return accept_({ waiting: req.ids.filter(function (id) { return all[id] && !all[id].taken; }) });
    }

    default:
      return refuse_('invalid');
  }
}

/** Les seules demandes permises à Home Assistant. */
function handleHome_(req, list) {
  var all = list.all();
  if (req.action === 'listTake') {
    var waiting = Object.keys(all).filter(function (id) { return !all[id].taken; });
    waiting.sort(function (a, b) { return all[a].at - all[b].at || all[a].n - all[b].n; });
    return accept_({ articles: waiting.map(function (id) { return { id: id, nom: all[id].text }; }) });
  }
  if (req.action === 'listDone' && isIds_(req.ids)) {
    var taken = {}, now = Date.now();
    req.ids.forEach(function (id) { if (all[id] && !all[id].taken) taken[id] = { taken: now }; });
    list.put(taken);
    return accept_({});
  }
  return refuse_('invalid');
}

function accept_(fields) {
  var out = { ok: true, version: SCRIPT_VERSION };
  for (var key in fields) out[key] = fields[key];
  return out;
}

function refuse_(error) {
  return { ok: false, version: SCRIPT_VERSION, error: error };
}

function isPhotoId_(id) {
  return typeof id === 'string' && /^[a-z0-9-]{8,64}$/.test(id);
}

function isIds_(ids) {
  return Array.isArray(ids) && ids.length <= 5000 && ids.every(isPhotoId_);
}

function isArticle_(item) {
  return !!item && isPhotoId_(item.id) && typeof item.text === 'string' && !!item.text.trim() && item.text.length <= 200;
}

function isBase_(text) {
  try {
    var data = JSON.parse(text);
    return !!data && data.app === 'recettes' && !!data.tables && !!data.deleted;
  } catch (e) {
    return false;
  }
}

// ---------- Entrées de l'application web ----------

function doGet() {
  return ContentService.createTextOutput('Script Recettes, version ' + SCRIPT_VERSION);
}

function doPost(e) {
  var answer;
  try {
    var props = PropertiesService.getScriptProperties();
    answer = handle(JSON.parse(e.postData.contents), {
      code: props.getProperty('CODE'),
      homeCode: props.getProperty('CODE_MAISON'),
      store: driveStore_(),
      list: articleList_(props),
      lock: withLock_
    });
  } catch (error) {
    console.error(error); // visible seulement dans le journal du script
    answer = refuse_('failure');
  }
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
}

// ---------- Articles pour Alexa ----------

/** Une propriété par article : ensemble, ils dépasseraient la taille permise pour une seule. */
function articleList_(props) {
  var PREFIX = 'ARTICLE_';
  return {
    all: function () {
      var stored = props.getProperties(), out = {};
      for (var key in stored) if (key.indexOf(PREFIX) === 0) out[key.slice(PREFIX.length)] = JSON.parse(stored[key]);
      return out;
    },
    put: function (articles) {
      var values = {};
      for (var id in articles) values[PREFIX + id] = JSON.stringify(articles[id]);
      props.setProperties(values);
    },
    remove: function (ids) {
      ids.forEach(function (id) { props.deleteProperty(PREFIX + id); });
    }
  };
}

// ---------- Drive ----------

var FILES = 'https://www.googleapis.com/drive/v3/files';
var UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
var FOLDER_TYPE = 'application/vnd.google-apps.folder';

function driveStore_() {
  var props = PropertiesService.getScriptProperties();

  function baseFile() {
    var id = props.getProperty('BASE');
    var file = id && info_(id);
    return file && !file.trashed ? file : null;
  }

  function photoIds(id) {
    var parent = props.getProperty('PHOTOS');
    if (!parent) return [];
    var q = "name = '" + id + ".jpg' and '" + parent + "' in parents and trashed = false";
    var answer = drive_('get', FILES + '?fields=files(id)&q=' + encodeURIComponent(q));
    return JSON.parse(answer.getContentText()).files.map(function (f) { return f.id; });
  }

  return {
    rev: function () {
      var file = baseFile();
      return file ? file.headRevisionId : '';
    },
    read: function () {
      return drive_('get', FILES + '/' + props.getProperty('BASE') + '?alt=media').getContentText('UTF-8');
    },
    write: function (text) {
      var file = baseFile();
      if (file) {
        var url = UPLOAD + '/' + file.id + '?uploadType=media&fields=headRevisionId';
        return JSON.parse(drive_('patch', url, 'application/json; charset=UTF-8', text).getContentText()).headRevisionId;
      }
      var parent = folder_('FOLDER', 'Recettes', null);
      var created = create_('recettes-data.json', 'application/json', parent, Utilities.base64Encode(text, Utilities.Charset.UTF_8));
      props.setProperty('BASE', created.id);
      return created.headRevisionId;
    },
    photoHas: function (id) {
      return photoIds(id).length > 0;
    },
    photoAdd: function (id, base64) {
      create_(id + '.jpg', 'image/jpeg', folder_('PHOTOS', 'photos', folder_('FOLDER', 'Recettes', null)), base64);
    },
    photoGet: function (id) {
      var ids = photoIds(id);
      if (!ids.length) return null;
      return Utilities.base64Encode(drive_('get', FILES + '/' + ids[0] + '?alt=media').getContent());
    },
    photoTrash: function (id) {
      photoIds(id).forEach(function (file) {
        drive_('patch', FILES + '/' + file, 'application/json', JSON.stringify({ trashed: true }));
      });
    }
  };
}

/** L'identifiant du dossier, créé s'il n'existe pas ou s'il est à la corbeille. */
function folder_(key, name, parent) {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(key);
  var known = id && info_(id);
  if (known && !known.trashed) return id;
  var body = { name: name, mimeType: FOLDER_TYPE };
  if (parent) body.parents = [parent];
  var created = JSON.parse(drive_('post', FILES + '?fields=id', 'application/json', JSON.stringify(body)).getContentText());
  props.setProperty(key, created.id);
  return created.id;
}

function info_(id) {
  var answer = drive_('get', FILES + '/' + id + '?fields=id,trashed,headRevisionId', null, null, true);
  return answer ? JSON.parse(answer.getContentText()) : null;
}

function create_(name, type, parent, base64) {
  var boundary = 'recettes' + Utilities.getUuid();
  var body = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify({ name: name, mimeType: type, parents: [parent] }) +
    '\r\n--' + boundary + '\r\nContent-Type: ' + type + '\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
    base64 + '\r\n--' + boundary + '--';
  var url = UPLOAD + '?uploadType=multipart&fields=id,headRevisionId';
  return JSON.parse(drive_('post', url, 'multipart/related; boundary=' + boundary, body).getContentText());
}

function drive_(method, url, type, payload, absentIsNull) {
  var options = {
    method: method,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true
  };
  if (payload) {
    options.contentType = type;
    options.payload = payload;
  }
  var answer = UrlFetchApp.fetch(url, options);
  var status = answer.getResponseCode();
  if (status === 404 && absentIsNull) return null;
  if (status >= 300) throw new Error('Drive a répondu ' + status + ' : ' + answer.getContentText().slice(0, 300));
  return answer;
}

// À programmer depuis Déclencheurs. Jamais exposé par doPost.
function sauvegardeHebdomadaire() {
  var store = driveStore_();
  if (!store.rev()) return;
  var data = JSON.parse(store.read());
  if (data.app !== 'recettes' || [1, 2].indexOf(data.version) < 0) throw new Error('Format de base inconnu');
  var tables = data.tables;
  var book = { app: 'recettes-backup', version: 2, exportedAt: new Date().toISOString(),
    recipes: tables.recipes, notes: tables.notes, categories: tables.categories };
  var files = [Utilities.newBlob(JSON.stringify(book), 'application/json', 'recettes.json')];
  var ids = new Set();
  book.recipes.forEach(function (r) {
    r.photos.forEach(function (id) { ids.add(id); });
    r.steps.forEach(function (s) { s.photos.forEach(function (id) { ids.add(id); }); });
  });
  ids.forEach(function (id) {
    if (!isPhotoId_(id)) throw new Error('Référence photo invalide');
    var photo = store.photoGet(id);
    if (!photo) throw new Error('Photo manquante ' + id);
    files.push(Utilities.newBlob(Utilities.base64Decode(photo), 'image/jpeg', 'photos/' + id + '.jpg'));
  });
  var folder = folder_('ARCHIVES', 'Sauvegardes', folder_('FOLDER', 'Recettes', null));
  var name = 'recettes-' + book.exportedAt.slice(0, 10) + '.zip';
  create_(name, 'application/zip', folder, Utilities.base64Encode(Utilities.zip(files).getBytes()));
}
