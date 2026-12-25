/* SPDX-License-Identifier: MIT · The page around the library: rails, panels, menus and Find */
'use strict';
// Runs last, once every module has added its controls. It arranges them, and keeps no second copy of a setting.
addEventListener('DOMContentLoaded', () => {
const shellIcon = (path) => JagoLook.icon(path);
const shellMake = (tag, id, className = '', html = '') => {
  const e = document.createElement(tag);
  if (id) e.id = id;
  if (className) e.className = className;
  e.innerHTML = html;
  return e;
};
const shellButton = (text, run) => {
  const b = shellMake('button');
  b.type = 'button';
  b.textContent = text;
  b.onclick = run;
  return b;
};
// Moves controls, by id or element, in order. A control a module left out is skipped.
const shellMove = (to, ...items) => to.append(...items.map((i) => (typeof i === 'string' ? $(i) : i)).filter(Boolean));
const shellNamed = (root, text) => [...root.querySelectorAll('button')].filter((b) => b.textContent.trim().startsWith(text));
const shellRename = (id, text, title) => {
  const b = $(id);
  if (!b) return;
  if (!b.title) b.title = title || b.textContent.trim();
  b.textContent = text;
};
// A rail button keeps its own id and action; it gains an icon and a short name.
const shellRailButton = (b, name, path) => {
  if (!b) return null;
  b.title ||= b.textContent.trim();
  b.className = b.classList.contains('active') ? 'active' : '';
  const label = document.createElement('span');
  label.textContent = name;
  b.innerHTML = shellIcon(path);
  b.append(label);
  return b;
};
const shellHeading = (text) => {
  const h = document.createElement('h3');
  h.textContent = text;
  return h;
};
const shellMenuButton = (id, menu, text, title) => {
  const b = shellMake('button', id, text ? 'btn' : 'sq', text || shellIcon('<path d="M5 12h.01M12 12h.01M19 12h.01"/>'));
  b.setAttribute('popovertarget', menu);
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  return b;
};
function shellFields(root) {
  if (!root) return;
  for (const label of root.querySelectorAll('label:has(>input[type=checkbox])')) label.classList.add('check');
  JagoLook.slides(root);
}
const SHELL_ART = {
  all: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  font: '<path d="M4 19 10.500 5h1L18 19M6.500 14h9M20 19h-4M2 19h4"/>',
  image: '<path d="M4 4h16v16H4zM4 16l5-5 5 5 2-2 4 4"/><circle cx="15.5" cy="8.5" r="1.5"/>',
  audio: '<path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/>',
  video: '<path d="M3 6h12v12H3zM15 10l6-3v10l-6-3z"/>',
  documents: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  projects: '<path d="M3 7h7l2 3h9v10H3zM3 7V4h7"/>',
  special: '<path d="m12 3 8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>',
  favourite: '<path d="M12 20 4.500 12.500a4.500 4.500 0 0 1 7.500-5 4.500 4.500 0 0 1 7.500 5z"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  shape: '<circle cx="9" cy="9" r="5.5"/><path d="M12 13h8v8h-8z"/>',
  template: '<path d="M4 4h16v5H4zM4 13h7v7H4zM15 13h5v7h-5z"/>',
  design: '<path d="M6 3h8l4 4v14H6zM12 11v6M9 14h6"/>',
  note: '<path d="M4 4h16v11l-5 5H4zM15 20v-5h5M8 9h8"/>',
  colour: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  pen: '<path d="m4 20 1-5L16 4l4 4L9 19zM14 6l4 4"/>',
  paste: '<path d="M8 5H5v16h14V5h-3M8 3h8v4H8zM9 13h6M9 17h4"/>',
  arrange: '<path d="M4 4h9v6H4zM16 4h4v10h-4zM4 13h5v7H4zM12 13h1v7M16 17h4v3h-4z"/>',
  frame: '<path d="M7 3v18M17 3v18M3 7h18M3 17h18"/>',
};

/* ---------- Library ---------- */
{
  const area = $('library'),
    places = area.querySelector('aside.left'),
    main = area.querySelector('main'),
    panel = area.querySelector('aside.inspector'),
    controls = main.querySelector('.libraryPaneControls'),
    old = [...main.querySelectorAll(':scope>.toolbar,:scope>.catalogFilters,:scope>details')];
  places.classList.add('places');
  const heading = places.querySelector('h2');
  heading.append(' ', $('countAll'));

  const rail = shellMake('aside', 'libraryRail', 'rail');
  rail.setAttribute('aria-label', 'Asset types');
  for (const [key, name] of [['all', 'All'], ['font', 'Fonts'], ['image', 'Images'], ['audio', 'Audio'], ['video', 'Video'], ['documents', 'Documents'], ['pdf', area.querySelector('[data-type=documents]') ? 'PDFs' : 'Documents'], ['special', 'Specialist']])
    shellMove(rail, shellRailButton(area.querySelector(`[data-type="${key}"]`), name, SHELL_ART[key] || SHELL_ART.documents));
  shellMove(rail, shellRailButton($('libraryProjects'), 'Projects', SHELL_ART.projects), shellRailButton($('favourites'), 'Favourites', SHELL_ART.favourite));
  area.prepend(rail);

  const bar = shellMake('div', 'libraryBar', 'deskBar fields'),
    status = shellMake('div', 'libraryStatus', 'deskStatus'),
    filterButton = shellMenuButton('filterButton', 'filterMenu', 'Filters');
  shellMove(bar, controls, 'search', 'sort', filterButton, shellMenuButton('toolButton', 'toolMenu', 'Tools'));
  const thumbs = $('thumbSize').closest('label');
  thumbs.title = 'Thumbnail size';
  shellMove(status, 'libraryScope', 'resultCount', 'selectPage', thumbs);
  main.prepend(bar, $('specimen'), status);
  $('specimen').classList.add('fields');

  // What to do with the assets you have chosen.
  const pill = shellMake('div', 'pickPill', 'pill', '<strong id="pickCount"></strong>');
  pill.hidden = true;
  main.append(pill);
  shellRename('quickPreview', 'Preview');
  shellRename('projectFileSelected', 'Collection…');
  shellRename('librarySelectionToBoard', 'Board…');
  shellMove(pill, 'quickPreview', 'compare', ...shellNamed(main, 'Tag selected'), 'projectFileSelected', 'librarySelectionToBoard', 'send', 'clearSelection');
  for (const b of shellNamed(pill, 'Tag selected')) b.textContent = 'Tag…';
  $('send').textContent = 'Use in Production';
  $('send').className = 'go';
  const clear = $('clearSelection');
  clear.className = 'sq';
  clear.title = 'Clear selection';
  clear.setAttribute('aria-label', clear.title);
  clear.innerHTML = shellIcon('<path d="M6 6l12 12M18 6 6 18"/>');

  const filters = $('filterMenu'),
    search = main.querySelector('.projectSearchTools');
  shellMove(filters, 'extensionFilter', 'fontCategory', 'fontSource', 'fontTechnology');
  if (search) {
    for (const id of ['projectMinWidth', 'projectMinDuration']) shellMove(filters, $(id)?.closest('label'));
    shellMove(filters, 'projectInspectSelected');
    search.querySelector('summary').remove();
    const inside = shellMake('details', '', '', '<summary>Search inside files</summary>');
    inside.append(...search.childNodes);
    filters.append(inside);
  }
  const filterTitle = filters.querySelector('h2,h3');
  filterTitle ? filterTitle.after(lookFilterRow()) : filters.prepend(lookFilterRow());
  shellMove(filters, 'filterSummary', 'resetFilters');
  shellMove($('addMenu'), 'import', 'folder', 'captureInboxFolder', 'examples');

  const tools = $('toolMenu'),
    group = (name, ...items) => {
      const found = items.map((i) => (typeof i === 'string' ? $(i) : i)).filter(Boolean);
      if (found.length) tools.append(shellHeading(name), ...found);
    };
  // The PDF tools button existed twice, beside the folders and above the grid.
  if (shellNamed(main, 'PDF tools').length) for (const b of shellNamed(places, 'PDF tools')) b.remove();
  const either = (text) => [...shellNamed(main, text), ...shellNamed(places, text)];
  group('Fonts', 'fontProof', ...either('Installed fonts'), 'fonts', ...either('Manage Windows fonts'));
  group('Documents', ...either('PDF tools'), ...either('Images → PDF'), 'batchDocumentsPDF', ...either('Convert documents'), 'documentSettings');
  group('Artwork', ...either('Sprite sheet'), ...either('Random preview'), 'libraryBrowseBoards', 'libraryTemplatesQuick');
  group('Organise', ...either('Duplicates & lookalikes'), ...either('Find embedded duplicates'), ...either('Folder changes'), ...either('Library health'), ...either('Prepare delivery'));

  const saved = places.querySelector('.savedViews'),
    collections = $('projectCollections').closest('section'),
    folders = shellMake('section', '', 'section', '<h3>Folders</h3>'),
    tags = shellMake('section', '', 'section', '<h3>Tags</h3>'),
    quick = shellMake('div', '', 'section'),
    plus = (section, id, title) => {
      const b = $(id);
      b.textContent = '+';
      b.className = 'sq';
      b.title = title;
      b.setAttribute('aria-label', title);
      section.querySelector('h3').append(b);
    };
  collections.querySelector('h3').textContent = 'Collections';
  plus(collections, 'newCollection', 'New collection');
  plus(saved, 'saveView', 'Save current search');
  const sources = $('manageSources');
  if (sources) $('librarySourcesQuick')?.remove();
  shellMove(folders, 'roots', 'clearFolder', sources || $('librarySourcesQuick'));
  shellMove(tags, 'tags');
  shellMove(quick, 'workflowInbox', 'shortlistOpen');
  const keep = [places.querySelector('.libraryPaneClose'), heading, quick, saved, collections, folders, tags, $('managedControls'), $('mode')].filter(Boolean),
    left = [...places.children, ...old].filter((e) => !keep.includes(e));
  places.append(...keep);
  $('mode').className = 'help';
  // Sweep what is left from the old columns and rows into Tools, so nothing goes out of reach.
  group('More', ...left.flatMap((box) => (box.matches('button') ? [box] : [...box.querySelectorAll('button')])));
  for (const box of left) if (!box.matches('button')) box.remove();
  panel.classList.add('panel', 'fields');
  panel.querySelector('h2').remove();
  shellFields(area);
  shellFields(filters);

  // Library's choices, shown again whenever the grid is drawn.
  const narrowing = ['extensionFilter', 'fontCategory', 'fontSource', 'fontTechnology', 'projectMinWidth', 'projectMinDuration'];
  const before = renderLibrary;
  renderLibrary = function () {
    before();
    pill.hidden = !selected.size;
    $('pickCount').textContent = selected.size + ' selected';
    $('compare').hidden = [...selected].filter((k) => asset(k)?.type === 'font').length < 2;
    const on = narrowing.filter((id) => $(id)?.value && $(id).value !== '0').length + (lookActive() ? 1 : 0);
    filterButton.textContent = on ? 'Filters · ' + on : 'Filters';
    filterButton.setAttribute('aria-pressed', !!on);
    for (const b of rail.children) b.setAttribute('aria-pressed', b.classList.contains('active'));
    tags.hidden = !$('tags').children.length;
    $('clearFolder').hidden = !rootFilter && !tagFilter;
    $('libraryClearScope').hidden = type === 'all' && !(rootFilter || tagFilter || managedSubFilter || currentCollection || favOnly || libraryProjectsOnly);
  };
  const detailsBefore = renderDetails;
  renderDetails = function () {
    detailsBefore();
    shellDetails();
  };
  Object.assign(JagoLibrary, { renderLibrary, renderDetails });
}

// One asset: the picture, the next step, what you know about it, then everything else.
function shellDetails() {
  const box = $('details');
  if (!asset(focus)) {
    box.innerHTML = '<div class="nothing"><h2>Nothing chosen</h2><p class="help">Click an asset to see it here. Tick several to work on them together. Double-click for a large preview.</p></div>';
    return;
  }
  const at = (q) => box.querySelector(':scope>' + q),
    picture = at('img') || at('video') || $('detailFont'),
    remove = $('removeAsset'),
    use = $('useAsset'),
    acts = shellMake('div', '', 'acts'),
    rest = shellMake('details', 'assetMore', '', '<summary>More with this asset</summary>'),
    colours = at('.lookPalette');
  rest.open = !!shellDetails.open;
  rest.ontoggle = () => (shellDetails.open = rest.open);
  if (use) use.className = 'go';
  shellMove(acts, ...shellNamed(box, 'Large preview'), 'detailFav', 'pinProjectAsset', 'assetFileToCollection', ...shellNamed(box, 'Add to reference board'), 'openOriginal');
  for (const [text, name] of [['Large preview', 'Preview'], ['Add favourite', 'Favourite'], ['♡ Add favourite', '♡ Favourite'], ['Pin to project', 'Pin'], ['Add to collection', 'Collection…'], ['Add to reference board', 'Board…']])
    for (const b of shellNamed(acts, text)) {
      b.title = b.textContent;
      b.textContent = name;
    }
  for (const b of acts.children) b.classList.remove('full');
  const facts = ['assetTags', 'assetCategory', 'assetUsageNote'].map((id) => $(id)?.closest('label')),
    path = [...box.querySelectorAll(':scope>p')].find((p) => p.querySelector(':scope>code')),
    first = [picture, colours, at('h2'), at('audio'), at('.badge'), path, use, acts, box.querySelector('.projectFileSummary'), ...facts].filter(Boolean),
    folds = [...box.querySelectorAll(':scope>details')];
  rest.append(...[...box.childNodes].filter((n) => !first.includes(n) && !folds.includes(n) && n !== remove));
  for (const s of rest.querySelectorAll(':scope>.section,:scope>.workflowActions')) if (!s.children.length) s.remove();
  box.replaceChildren(...first, ...folds, rest);
  if (remove) rest.append(remove);
  shellFields(box);
}

/* ---------- Production ---------- */
{
  const area = $('production'),
    left = area.querySelector('aside.left'),
    main = area.querySelector('main'),
    panel = area.querySelector('aside.inspector'),
    batchArea = $('batchArea'),
    rail = shellMake('aside', 'productionRail', 'rail');
  rail.setAttribute('aria-label', 'Add to the design');
  for (const [id, name, art] of [['addText', 'Text', 'text'], ['addShape', 'Shape', 'shape'], ['chooseImages', 'Artwork', 'image'], ['templateGallery', 'Templates', 'template'], ['newLayout', 'New design', 'design']]) shellMove(rail, shellRailButton($(id), name, SHELL_ART[art]));
  main.classList.add('stage');

  const top = shellMake('div', 'designPill', 'pill top');
  shellMove(top, 'boardList', shellMenuButton('', 'designMenu', '', 'Rename, copy or add designs'));
  $('addBoard').textContent = 'New blank design';
  $('duplicateBoard').textContent = 'Duplicate design';
  $('renameBoard').textContent = 'Rename design…';
  shellMove($('designMenu'), 'addBoard', 'duplicateBoard', 'renameBoard', 'saveUserTemplate', 'contactSheet', 'removeBoard');
  const view = shellMake('div', 'productionView', 'pill low');
  shellMove(view, 'fit', 'zoomLabel', ...shellNamed(main, 'Layout tools'));
  const way = shellMake('div', 'makeMode', 'pill top seg');
  $('canvasMode').textContent = 'Layout';
  $('batchMode').textContent = 'Batch';
  $('canvasMode').className = $('batchMode').className = '';
  shellMove(way, 'canvasMode', 'batchMode');
  main.prepend(main.querySelector('.libraryPaneControls'), top, way, $('productionEditingMode'), view);
  main.querySelector('[data-pane=showNavigation]').remove();

  // Three tabs share the panel: the chosen layer, the order of layers, and the canvas under them.
  const tabs = shellMake('div', 'makeTabs', 'seg'),
    pages = { selection: shellMake('section'), layers: shellMake('section', 'makeLayers'), canvas: shellMake('section', 'makeCanvas') };
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Design settings');
  const show = (name) => {
    for (const [key, page] of Object.entries(pages)) page.hidden = key !== name;
    for (const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.make === name);
  };
  for (const [key, name] of [['selection', 'Selection'], ['layers', 'Layers'], ['canvas', 'Canvas']]) {
    const b = shellButton(name, () => show(key));
    b.dataset.make = key;
    tabs.append(b);
  }
  shellMove(pages.selection, 'layerDetails', 'alignmentTools');
  const row = shellMake('div', '', 'acts');
  shellMove(row, 'selectAllLayers', 'groupLayers', 'ungroupLayers', 'alignLayers');
  shellMove(pages.layers, 'layers', row, shellMake('p', '', 'help', 'Shift-click to choose several layers. Drag the round handle above a layer to turn it, and its corners to resize. Hold Alt to move without snapping.'));
  const size = shellMake('div', '', 'pair two');
  $('docWidth').previousSibling.data = 'Width';
  $('docHeight').previousSibling.data = 'Height';
  shellMove(size, $('docWidth').closest('label'), $('docHeight').closest('label'));
  $('template').setAttribute('aria-label', 'Canvas format');
  shellMove(pages.canvas, shellHeading('Size'), 'template', size, 'applySize', $('scaleWithFormat').closest('label'), shellHeading('Background'), $('background').closest('label'), $('clearCanvas').closest('label'));

  // Batch has its own settings; the picture it makes takes the stage.
  const batch = shellMake('section', 'batchPanel');
  $('exportBatch').className = 'btn';
  batch.append(...[...batchArea.childNodes].filter((n) => !['batchPreview', 'batchInfo'].includes(n.id)));
  panel.classList.add('panel', 'fields');
  panel.replaceChildren(panel.querySelector('.libraryPaneClose'), tabs, ...Object.values(pages), batch);

  const menu = $('exportMenu');
  $('exportLayout').className = 'go';
  $('dimensions').className = 'help';
  shellMove(menu, 'dimensions', 'layoutFormat', 'exportLayout', shellHeading('Other exports'), 'printRoomOpen', ...$('productionExportMore').querySelectorAll('button'));

  // Whatever is left in the old column or bars keeps a place under Layers.
  for (const box of [left, ...main.querySelectorAll(':scope>.toolbar,:scope>footer')]) {
    shellMove(row, ...box.querySelectorAll('button:not(.libraryPaneClose)'));
    box.remove();
  }
  area.prepend(rail);

  const layersBefore = renderLayerDetails;
  let shown = null;
  renderLayerDetails = function () {
    layersBefore();
    const chosen = layer(),
      box = $('layerDetails');
    if (!chosen) box.innerHTML = '<div class="nothing"><h2>Nothing chosen</h2><p class="help">Click something on the canvas to change it, or add text, shapes and artwork from the left.</p></div>';
    $('alignmentTools').hidden = !chosen;
    if (chosen && chosen.id !== shown && !pages.canvas.hidden) show('selection');
    shown = chosen?.id || null;
    shellFields(box);
  };
  const modeSync = () => {
    const on = !batchArea.classList.contains('hidden');
    document.body.dataset.make = on ? 'batch' : 'canvas';
    $('canvasMode').setAttribute('aria-pressed', !on);
    $('batchMode').setAttribute('aria-pressed', on);
    shellGo();
  };
  new MutationObserver(modeSync).observe(batchArea, { attributes: true, attributeFilter: ['class'] });
  queueMicrotask(modeSync);
  show('selection');
  shellFields(panel);
  shellFields(menu);
  addEventListener('resize', () => workspace === 'production' && draw());
}

/* ---------- Boards ---------- */
{
  const area = referencePanel,
    left = area.querySelector(':scope>aside:not(#referenceInspector)'),
    main = area.querySelector('.referenceMain'),
    toolbar = main.querySelector('.referenceToolbar'),
    rail = shellMake('aside', 'boardRail', 'rail');
  rail.setAttribute('aria-label', 'Add to the board');
  for (const [b, name, art] of [[$('referenceFiles'), 'Images', 'image'], [$('referenceAddAssets'), 'Library', 'all'], [$('referenceNote'), 'Note', 'note'], [$('referenceSwatch'), 'Colour', 'colour'], [$('boardDraw'), 'Draw', 'pen'], [$('referencePaste'), 'Paste', 'paste'], [$('referenceArrange'), 'Arrange', 'arrange'], [shellNamed(left, 'Artboard frame')[0], 'Artboard', 'frame']]) shellMove(rail, shellRailButton(b, name, SHELL_ART[art]));

  const top = shellMake('div', 'boardPill', 'pill top'),
    view = shellMake('div', 'boardView', 'pill low');
  shellMove(top, 'referenceBoards', shellMenuButton('', 'boardMenuPanel', '', 'Board options'));
  shellRename('referenceFit', 'Fit', 'Show the whole board');
  shellRename('referenceFocus', 'Selection', 'Zoom to the selection');
  shellMove(view, 'referenceFit', 'referenceActual', 'referenceFocus', 'referenceFocusView', 'boardPresentStart', 'referenceStatus');

  const menu = $('boardMenuPanel'),
    checks = [...left.querySelectorAll('#boardDirectCommands label'), $('referenceGray').closest('label'), $('referencePin').closest('label')];
  shellMove(menu, shellHeading('This board'), 'referenceNew', 'referenceRename', 'referenceRemove', shellHeading('Artwork'), 'referenceAddSelected', ...shellNamed(left, 'Align selected'), 'referenceDuplicate', 'referenceDelete', 'referenceContact', 'referenceProduction', 'referencePNG', shellHeading('View'), ...checks, 'openJagoBoard');
  shellMove(menu, ...left.querySelectorAll('button'), ...toolbar.querySelectorAll('button'));
  // The bar has one Undo and one Redo for every page.
  $('referenceUndo').hidden = $('referenceRedo').hidden = true;
  for (const b of menu.querySelectorAll('button')) {
    b.classList.remove('full');
    b.addEventListener('click', () => menu.hidePopover());
  }
  toolbar.remove();
  left.remove();
  main.prepend(top, view);
  main.classList.add('stage');
  main.before(rail);
  $('referenceInspector').classList.add('panel', 'fields');
  shellFields(menu);
  const before = referenceInspect;
  referenceInspect = function () {
    before();
    const box = $('referenceInspector');
    if (!referenceSelection.size) box.append(shellMake('p', '', 'help', 'Drag an empty part of the board to choose several references. The wheel zooms at the pointer; Space or the middle button moves the board.'));
    shellFields(box);
  };
}

/* ---------- Shared by every page ---------- */
const SHELL_DESKS = { home: 'homeTab', library: 'libraryTab', production: 'productionTab', references: 'referenceTab' };
// The amber button is the next step for the page you are on.
function shellGo() {
  const batch = workspace === 'production' && !$('batchArea').classList.contains('hidden');
  $('addTop').hidden = !['home', 'library'].includes(workspace);
  $('exportTop').hidden = workspace !== 'production' || batch;
  $('batchTop').hidden = !batch;
  $('boardTop').hidden = workspace !== 'references';
}
const shellWorkspaceBefore = setWorkspace;
setWorkspace = function (next) {
  document.body.dataset.desk = next;
  const out = shellWorkspaceBefore(next);
  for (const [key, id] of Object.entries(SHELL_DESKS)) $(id).setAttribute('aria-current', key === workspace);
  for (const menu of document.querySelectorAll('[popover]:popover-open')) menu.hidePopover();
  shellGo();
  return out;
};
JagoLibrary.setWorkspace = setWorkspace;
const shellUndo = (redo) => (workspace === 'references' ? referenceRestore(redo) : workspace === 'library' ? collectionUndo(redo) : workspace === 'production' && undo(redo));
$('undo').onclick = () => shellUndo(false);
$('redo').onclick = () => shellUndo(true);

const shellHomeBefore = renderProjectHome;
renderProjectHome = function () {
  shellHomeBefore();
  const tools = homePanel.querySelector('.workflowHealthActions'),
    more = tools?.querySelector('details');
  if (more) {
    tools.append(...more.querySelectorAll('button'));
    more.remove();
    const box = shellMake('section', 'homeTools', '', '<h2>Project tools</h2>');
    box.append(tools);
    homePanel.querySelector('.projectHomeColumns>div').append(box);
  }
  const progress = homePanel.querySelector(':scope>.creativeProgress'),
    counts = homePanel.querySelector('.projectHero p:not(.eyebrow)');
  if (progress && counts) counts.after(progress);
};
JagoLibrary.projectHome = renderProjectHome;
const shellDialogBefore = dialog;
dialog = function (...args) {
  const out = shellDialogBefore(...args);
  for (const label of $('dialogBody').querySelectorAll('label:has(>input[type=checkbox])')) label.classList.add('check');
  return out;
};

/* Find anything: pages, tools, assets, designs and boards */
function shellCollect(add) {
  const clean = (b) => (b.title && b.textContent.trim().length < 3 ? b.title : b.textContent).replace(/[＋…]/g, '').replace(/\s+/g, ' ').trim(),
    from = (q, where, desk) => {
      for (const b of document.querySelectorAll(q))
        if (!b.hidden && !b.classList.contains('hidden') && !b.classList.contains('narrow') && clean(b).length > 1)
          add(clean(b), where, () => {
            if (desk && workspace !== desk) setWorkspace(desk);
            b.click();
          });
    };
  for (const [key, id] of Object.entries(SHELL_DESKS)) add($(id).textContent, 'Go to', () => setWorkspace(key));
  from('#libraryRail button', 'Show in Library', 'library');
  from('#addMenu button', 'Add', 'library');
  from('#toolMenu button,.places .section>button,.places h3>button,#managedControls button', 'Library', 'library');
  from('#productionRail button,#designMenu button,#makeLayers .acts button,#productionView button,#exportMenu button', 'Production', 'production');
  from('#boardRail button,#boardMenuPanel button', 'Boards', 'references');
  from('#appMenu button,#save,#sendSlot button,#workflowTasksButton', 'Library menu');
  from('#projectHome button:not(.projectAsset)', 'Project', 'home');
  for (const e of $('filterMenu').querySelectorAll('label,:scope>select'))
    add(e.getAttribute('aria-label') || JagoLook.own(e), 'Filters', () => {
      setWorkspace('library');
      $('filterMenu').showPopover();
      JagoLook.flash(e);
    });
  for (const e of $('makeCanvas').querySelectorAll('label'))
    add(JagoLook.own(e), 'Canvas', () => {
      setWorkspace('production');
      $('canvasMode').click();
      document.querySelector('[data-make=canvas]').click();
      JagoLook.flash(e);
    });
  for (const a of state.assets.slice(0, 5000)) add(a.name, a.type === 'font' ? 'Font' : 'Asset', () => projectBrowse([a.id]));
  for (const b of state.creative.referenceBoards)
    add(b.name, 'Board', () => {
      setWorkspace('references');
      JagoLook.choose($('referenceBoards'), b.id);
    });
  for (const o of $('boardList').options)
    add(o.textContent, 'Design', () => {
      setWorkspace('production');
      JagoLook.choose($('boardList'), o.value);
    });
  for (const o of $('theme').options) add(o.textContent, 'Appearance', () => JagoLook.choose($('theme'), o.value));
}
$('findTool').onclick = JagoLook.finder(shellCollect, () => !!drag || !!referenceGesture);
JagoLook.menus();
JagoLook.placeSend();
renderLibrary();
renderDetails();
renderLayerDetails();
setWorkspace(workspace);
window.libraryShellReady = true;
});
