const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const read = name => fs.readFileSync('workflow_navigator/' + name, 'utf8');
const settings = new Map();
const drawnText = new Map();
const windows = [];
const noop = () => {};

function Dialog() {}
Dialog.prototype.resize = noop;
Dialog.prototype.execute = function() { return this.result; };
Dialog.prototype.ok = function() { this.result = 1; };
Dialog.prototype.scaledResource = name => name;
function Control(parent) { this.dialog = parent instanceof Dialog ? parent : parent.dialog; }
Control.prototype.hide = Control.prototype.setMinSize = Control.prototype.setMinHeight = noop;
Control.prototype.setScaledFixedSize = noop;
function ComboBox(parent) {
  Control.call(this, parent);
  this.items = [];
  this.currentItem = 0;
}
ComboBox.prototype.clear = function() { this.items = []; };
ComboBox.prototype.addItem = function(item) { this.items.push(item); };
function TreeBox(parent) {
  Control.call(this, parent);
  this.nodes = [];
  this.setMinSize = noop;
}
TreeBox.prototype.clear = function() { this.nodes = []; };
function TreeBoxNode(tree) { tree.nodes.push(this); }
TreeBoxNode.prototype.setText = function(column, label) { this.label = label; };
function Sizer() { this.add = this.addStretch = noop; }

function ImageWindow(width, height, channels, bits, real, isColor, id) {
  let property;
  this.mainView = {
    id, isNull:false, image:{width, height, isColor, blend:noop},
    setPropertyValue:(name, value) => { property = value; return true; },
    propertyValue:name => name === 'WorkflowNavigator:Checklist' ? property : null,
    beginProcess:noop, endProcess:noop
  };
  let outerHeight;
  Object.defineProperty(this, 'height', {
    get:() => outerHeight,
    set:value => { outerHeight = Math.max(value, 180); }
  });
  this.show = this.bringToFront = noop;
  this.fitWindow = () => {
    this.width = width + 12;
    this.height = Math.min(height, 400) + 26;
    this.viewportPosition = {x:0, y:0};
  };
  Object.defineProperty(this, 'visibleViewportRect', {get() {
    const visibleHeight = this.height - 26;
    return {width:this.width - 12 - (visibleHeight < height ? 15 : 0), height:visibleHeight};
  }});
  this.forceClose = () => { windows.splice(windows.indexOf(this), 1); };
  windows.push(this);
}
ImageWindow.windows = ImageWindow.openWindows = windows;
function openView({id, path = '', color = false, fits = [], filter = null, current = [], initial = []}) {
  const history = ids => ids.map(name => ({processId:() => name}));
  return {isNull:false, filePath:path, keywords:fits, mainView:{id, isNull:false, image:{isColor:color},
    propertyValue:name => name === 'Instrument:Filter:Name' ? filter : null,
    processing:history(current), initialProcessing:history(initial)}};
}

const context = vm.createContext({
  console, Dialog, Control, ComboBox, TreeBox, TreeBoxNode, ImageWindow,
  Label:Control, PushButton:Control, CheckBox:Control, TextBox:Control, ToolButton:Control,
  SpinBox:function(){ this.setRange = noop; },
  Point:function(x, y){ this.x = x; this.y = y; },
  HorizontalSizer:Sizer, VerticalSizer:Sizer, DataType_UCString:0, UndoFlag_NoSwapFile:0,
  Settings:{read:key => settings.get(key), write:(key, type, value) => settings.set(key, value)},
  MessageBox:function(message){ this.execute = () => { throw new Error(message); }; },
  Font:function(){ this.height = 12; this.ascent = 9; this.width = text => text.length * 7; },
  Bitmap:function(width,height){ this.width = width; this.height = height; },
  Brush:function(){}, Pen:function(){},
  Graphics:function(){
    this.fillRect = this.drawRect = this.drawLine = this.end = noop;
    this.drawText = (x, y, text) => drawnText.set(y, text);
  }
});
const script = read('WorkflowNavigator.js').replace(/^#.*$/gm, '').replace(/\nmain\(\);\s*$/, '');
const evaluate = code => vm.runInContext(code, context);
evaluate(['Object.assign = undefined;', read('guide_data.jsh'), read('custom_workflows.jsh'),
  read('workspace_checklist.jsh'), read('process_history.jsh'), read('workflow_engine.jsh'),
  read('module_bridge.jsh'), script].join('\n'));
const json = value => JSON.parse(JSON.stringify(value));

for (const [input, expected] of [
  ['L', ['L']], ['lum', ['L']], ['Luminance', ['L']],
  ['red', ['R']], ['GREEN', ['G']], ['blue', ['B']],
  ['Ha', ['Ha']], ['Halpha', ['Ha']], ['H-alpha', ['Ha']], ['H_alpha', ['Ha']], ['Hα', ['Ha']],
  ['Halpha656nm', ['Ha']], ['O[III]', ['OIII']], ['[O III]', ['OIII']], ['O3', ['OIII']],
  ['S[II]', ['SII']], ['SulphurII', ['SII']], ['S-2', ['SII']],
  ['Halpha/[O III]', ['Ha','OIII']], ['L-eXtreme', ['Dual']],
  ['masterLight_FILTER-Halpha_mono_autocrop.xisf', ['Ha']], ['HaOIIILRGB', ['L','Ha','OIII','RGB']],
  ['mono_autocrop', []], ['HalphaCentauri', []]
]) {
  context.input = input;
  assert.deepEqual(json(evaluate('wnExtractChannels(input)')), expected, input);
}

function workflow(channels, route = 'auto') {
  context.channels = channels;
  context.route = route;
  const result = evaluate('wnBuildWorkflow(channels, route)');
  assert.ok(!result.steps.some(step => evaluate('wnIsStackInspection(' + JSON.stringify(step) + ')')));
  assert.equal(new Set(result.steps.map(step => step.id)).size, result.steps.length);
  return result;
}
function checkOrder(result, ids) {
  let last = -1;
  for (const id of ids) {
    const index = result.steps.findIndex(step => step.id === id);
    assert.ok(index > last, id + ' missing or out of order in ' + result.family);
    last = index;
  }
}
let result = workflow(['L','R','G','B','Ha']);
assert.equal(result.family, 'LRGB');
assert.equal(result.combo, 'HaLRGB');
checkOrder(result, ['color-3','ha-subtract','ha-stretch','color-9','l-stretch','nb-rgb-blend','lab-combine']);
result = workflow(['L','Ha','OIII','RGB'], 'galaxy');
assert.equal(result.family, 'Galaxy / LRGB');
checkOrder(result, ['galaxy-4','ha-subtract','oiii-subtract','galaxy-15','galaxy-17','nb-rgb-blend','lab-combine']);
assert.match(result.steps.find(step => step.id === 'lab-combine').detail, /enable only L\*/);
checkOrder(workflow(['L','RGB'], 'dust'), ['dust-4','dust-14','l-stretch','lab-combine']);
assert.equal(workflow(['Ha','OIII','SII','RGB']).family, 'SHO Emission Nebula');
assert.equal(workflow(['Ha','OIII']).family, 'HOO / Supernova Remnant');
assert.equal(workflow(['Ha','OIII','RGB']).family, 'Broadband / OSC');
assert.equal(workflow(['Dual']).steps[0].id, 'dual-extract');
assert.equal(workflow(['OSC','Dual']).combo, 'OSC + dual band');
assert.equal(workflow(['Ha']).family, 'Incomplete channel set');
assert.equal(workflow(['Ha'], 'sho').steps[0].id, 'confirm-inputs');

context.template = {format:'WorkflowNavigator',version:1,name:'Custom test',
  steps:[{id:'step-a',title:'Inspect',detail:'Use STF',lane:0},{id:'step-b',title:'Stretch',detail:'Use GHS',lane:1}]};
assert.deepEqual(json(evaluate('wnValidateCustom(template)')), context.template);
assert.equal(evaluate('wnProgressKey(["L"], {templateId:"custom-test",family:"Name one"})'),
  evaluate('wnProgressKey(["L"], {templateId:"custom-test",family:"Renamed"})'));

windows.push(
  openView({id:'Andromeda_Lum', path:'/work/stack.xisf', current:['GeneralizedHyperbolicStretch']}),
  openView({id:'DifferentLRGB_LRGB', path:'/work/output.xisf', color:true, filter:'Red'}),
  openView({id:'generic_master', path:'/elsewhere/integration.xisf',
    fits:[{name:'OBJECT', get value(){ throw new Error('The object name should never be read'); }},
          {name:'FILTER', value:"'Halpha'"}]}),
  openView({id:'no_tag', path:'/another/whatever.xisf', filter:'O[III]'}),
  openView({id:'masterFlat_SII', filter:'SII'}),
  openView({id:'preview_RGB', color:true, filter:'Green'})
);
ImageWindow.windows = windows.concat(openView({id:'closing_SII'}));
assert.deepEqual(json(evaluate('wnCollectChannels()')), ['L','Ha','OIII','RGB']);
windows[2] = openView({id:'Halpha', path:'/elsewhere/integration.xisf'});
assert.deepEqual(json(evaluate('wnCollectChannels()')), ['L','Ha','OIII','RGB'], 'A named view can identify a generically named file');
windows[2] = openView({id:'renamed', path:'/elsewhere/masterLight_FILTER-Halpha_mono_autocrop.xisf'});
assert.deepEqual(json(evaluate('wnCollectChannels()')), ['L','Ha','OIII','RGB'], 'A filename can identify a generically named view');
assert.deepEqual(json(evaluate('wnImageChannels(ImageWindow.openWindows[1])')), ['L','RGB'], 'A combined color view can have stale FILTER metadata');
windows.pop();
windows.pop();
windows[3] = openView({id:'WBPP_RGB', color:true, filter:'L-eXtreme'});
assert.deepEqual(json(evaluate('wnImageChannels(ImageWindow.openWindows[3])')), ['Dual']);
windows.pop();

evaluate('var dialog = new WorkflowNavigatorDialog');
assert.equal(evaluate('dialog.channelsLabel.text'), 'L  Ha  RGB');
assert.equal(evaluate('dialog.workflow.family'), 'LRGB');
assert.equal(settings.get('WorkflowNavigator/v1/route/channels%2FL%2BHa%2BRGB'), 'auto');
evaluate('dialog.routeCombo.currentItem = 1; dialog.routeCombo.onItemSelected(1)');
assert.equal(evaluate('dialog.workflow.family'), 'Galaxy / LRGB');
assert.equal(settings.get('WorkflowNavigator/v1/route/channels%2FL%2BHa%2BRGB'), 'galaxy');
evaluate('var reopened = new WorkflowNavigatorDialog; reopened.pinChecklist.onClick()');
assert.equal(evaluate('reopened.workflow.family'), 'Galaxy / LRGB');
const pinKey = evaluate('reopened.pinOnExit.key');
assert.equal(pinKey, 'progress/channels%2FL%2BHa%2BRGB/galaxylrgb');
const card = evaluate('var pin = reopened.pinOnExit; wnShowPin(pin, wnLoadProgress(pin.key), true)');
ImageWindow.windows = windows;
assert.equal(evaluate('wnReadPin(wnPinWindow(pin.key)).view.mode'), 'one');
assert.deepEqual(json(evaluate('wnReadPin(wnPinWindow(pin.key)).checkedStages')), [],
  'Luminance-only GHS does not mark the RGB stretch');
assert.equal(evaluate('wnShowPin(pin, wnLoadProgress(pin.key), false)'), card);
assert.deepEqual(json(evaluate('wnCollectChannels()')), ['L','Ha','RGB'], 'The pinned card is not a source image');

windows.push(openView({id:'any_RGB_starless', color:true,
  current:['GeneralizedHyperbolicStretch','StarXTerminator'], initial:['SpectrophotometricColorCalibration']}));
settings.set('WorkflowNavigator/v1/' + pinKey, '{"galaxy-12":false}');
evaluate('reopened = new WorkflowNavigatorDialog');
assert.equal(evaluate('wnPinWindow(pin.key)'), card);
assert.deepEqual(json(evaluate('wnReadPin(wnPinWindow(pin.key)).checkedStages')), ['galaxy-9','galaxy-15']);
assert.deepEqual(JSON.parse(settings.get('WorkflowNavigator/v1/' + pinKey)),
  {'galaxy-12':false,'galaxy-9':true,'galaxy-15':true});
assert.equal(evaluate('wnStepChecked(wnLoadProgress(pin.key), "galaxy-16")'), false, 'A first GHS pass does not mark the second pass');

context.oldPin = {key:'progress/oldtarget/galaxylrgb',title:'Galaxy / LRGB',target:'Old Target',
  combo:'HaLRGB',stages:[{id:'galaxy-2',title:'Inspect the masters',detail:''},
    {id:'galaxy-3',title:'Crop identically',detail:''}]};
settings.set('WorkflowNavigator/v1/' + context.oldPin.key, '{"galaxy-3":true}');
evaluate(`var legacyCard = new ImageWindow(400, 128, 3, 8, false, true, "Checklist_OldTarget");
  legacyCard.mainView.setPropertyValue(WN_PIN_PROPERTY, JSON.stringify(oldPin));
  wnEditPin(oldPin)`);
assert.equal(evaluate('wnStepChecked(wnLoadProgress(oldPin.key), "galaxy-3")'), true);
assert.equal(evaluate('wnReadPin(wnPinWindow(oldPin.key)).stages.length'), 1);
assert.equal(evaluate('"target" in wnReadPin(wnPinWindow(oldPin.key))'), false);

context.browsePin = {key:'progress/browse/test', title:'Browse test', channels:[],
  stages:Array.from({length:8}, (_, i) => ({id:'step-' + i, title:'Stage ' + (i + 1)}))};
drawnText.clear();
const browseCard = evaluate('var browseCard = wnShowPin(browsePin, {}, true); browseCard');
assert.equal(browseCard.mainView.image.width, 244);
assert.equal(browseCard.visibleViewportRect.width, 244);
assert.equal(browseCard.visibleViewportRect.height, 154);
assert.equal(browseCard.mainView.image.height, 8 * 154, 'Every step stays in the scrollable image');
assert.deepEqual([...drawnText].filter(([y]) => y < 154).map(([, title]) => title), ['1. Stage 1']);
assert.ok([...drawnText.values()].includes('8. Stage 8'));
evaluate('browseCard.viewportPosition = new Point(0, 90); wnShowPin(browsePin, {}, true)');
assert.equal(browseCard.viewportPosition.y, 90, 'Revealing the same pin keeps its scroll position');
assert.equal(settings.has('WorkflowNavigator/v1/' + context.browsePin.key), false);

evaluate('browsePin.view.mode = "three"; browseCard = wnShowPin(browsePin, {"step-0":true}, false)');
assert.equal(evaluate('browseCard.visibleViewportRect.height'), 154);
assert.equal(evaluate('browseCard.viewportPosition.y'), 154, 'Tracking starts at the first unchecked step');
evaluate('browsePin.view = {mode:"custom", count:4}; browseCard = wnShowPin(browsePin, {}, false)');
assert.equal(evaluate('browseCard.visibleViewportRect.height'), 154);
assert.deepEqual(json(evaluate('wnLoadPinned(browsePin.key).view')), {mode:'custom', count:4});
evaluate('browsePin.view.mode = "all"; browseCard = wnShowPin(browsePin, {"step-0":true}, false)');
assert.equal(evaluate('browseCard.visibleViewportRect.height'), 34 + 8 * 18);
assert.equal(drawnText.get(28), '1 / 8 complete');

evaluate(`var execute = Dialog.prototype.execute;
  Dialog.prototype.execute = function(){ this.pinView.mode.currentItem = 2; this.pinView.count.value = 6; };
  wnEditPin( wnLoadPinned( browsePin.key ) );
  Dialog.prototype.execute = execute;`);
assert.deepEqual(json(evaluate('wnLoadPinned(browsePin.key).view')), {mode:'custom', count:6});
assert.equal(evaluate('wnPinWindow(browsePin.key).visibleViewportRect.height'), 180);

context.customPin = {key:'progress/channels%2FRGB/custom-test', stages:[
  {id:'step-first',title:'First GHS pass'}, {id:'step-second',title:'Second GHS pass'},
  {id:'step-stars',title:'Run Star X Terminator'}, {id:'step-starnet',title:'Run StarNet'}]};
assert.equal(evaluate('wnSyncProgress(customPin, wnLoadProgress(customPin.key))'), true);
assert.deepEqual(JSON.parse(settings.get('WorkflowNavigator/v1/' + context.customPin.key)), {'step-stars':true});

const nativeRows = record => record.split('\n').map(line => line.split('\t').map(decodeURIComponent));
const nativeDetected = nativeRows(evaluate('wnModuleWorkflow("detect", "", "", "", false)'));
assert.deepEqual(nativeDetected[0].slice(0, 4), ['WN1', 'L,Ha,RGB', 'galaxy', pinKey]);
assert.ok(nativeDetected.some(row => row[0] === 'step' && row[1] === 'galaxy-9' && row[4] === '1'));
const nativeUnchecked = nativeRows(evaluate('wnModuleWorkflow("check", "L,Ha,RGB", "galaxy-9", pin.key, false)'));
assert.ok(nativeUnchecked.some(row => row[0] === 'step' && row[1] === 'galaxy-9' && row[4] === '0'),
  'Manually cleared native checkmarks survive history refresh');
assert.equal(evaluate('wnStepChecked(wnLoadProgress(pin.key), "galaxy-9")'), false,
  'The fallback reads progress saved by the native process');
assert.throws(() => evaluate('wnModuleWorkflow("check", "L,Ha,RGB", "galaxy-9", "other", true)'), /workflow changed/);
assert.deepEqual(nativeRows(evaluate('wnModuleRecord("step", "step-id", "Hα %", "line 1\\n\\tline 2", "0")'))[0],
  ['step', 'step-id', 'Hα %', 'line 1\n\tline 2', '0']);
const nativeEmpty = nativeRows(evaluate('wnModuleWorkflow("refresh", "", "", "", false)'));
assert.deepEqual(nativeEmpty[0], ['WN1', '', 'auto', '', '']);
assert.ok(nativeEmpty.slice(1).every(row => row[0] === 'route'));
const responseName = 'WorkflowNavigator-' + 'A'.repeat(24);
const parameters = {wnModuleAction:'detect', wnModuleOutput:'/tmp/' + responseName + '.txt'};
let response;
context.Parameters = {has:key => key in parameters, getString:key => parameters[key]};
context.File = {extractName:() => responseName, exists:() => true,
  writeTextFile:(path, data) => { response = [path, data]; }};
evaluate(read('WorkflowNavigatorEngine.js').replace(/^#.*$/gm, ''));
assert.equal(response[0], parameters.wnModuleOutput);
assert.deepEqual(nativeRows(response[1])[0], nativeDetected[0]);
console.log('Workflow Navigator workspace, fallback pin, and module bridge tests passed.');
