const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const guide = fs.readFileSync('workflow_navigator/guide_data.jsh', 'utf8');
const customs = fs.readFileSync('workflow_navigator/custom_workflows.jsh', 'utf8').split('function WNWorkflowEditor')[0];
const astrometry = fs.readFileSync('workflow_navigator/astrometry.jsh', 'utf8');
const workspace = fs.readFileSync('workflow_navigator/workspace_checklist.jsh', 'utf8');
const history = fs.readFileSync('workflow_navigator/process_history.jsh', 'utf8');
const script = fs.readFileSync('workflow_navigator/WorkflowNavigator.js', 'utf8')
  .split('function WorkflowNavigatorDialog()')[0]
  .split('\n').filter(line => !line.startsWith('#')).join('\n');
const settings = new Map();
const context = vm.createContext({ console, Dialog:function(){}, DataType_UCString:0,
  Settings:{ read:key => settings.get(key), write:(key, type, value) => settings.set(key, value) } });
vm.runInContext([guide, astrometry, customs, workspace, history, script].join('\n'), context);
const evalIn = code => vm.runInContext(code, context);
function workflow(names, objectType='Auto') {
  context._names = names;
  context._objectType = objectType;
  return evalIn(`(function () {
    var map = {};
    for (var i = 0; i < _names.length; ++i) {
      var channels = wnExtractChannels(_names[i]);
      for (var j = 0; j < channels.length; ++j) map[channels[j]] = true;
    }
    var name = wnTarget(_names[0]);
    return wnBuildWorkflow({target:name, channels:map, type:wnType(name, wnChannelList(map)), files:[]}, _objectType);
  })()`);
}
function check(names, type, combo, family, minSteps) {
  const result = workflow(names);
  assert.equal(result.kind, type, names.join(', '));
  assert.equal(result.combo, combo, names.join(', '));
  assert.match(result.family, family, names.join(', '));
  assert.ok(result.steps.length >= minSteps, names.join(', '));
  assert.equal(new Set(result.steps.map(s => s.id)).size, result.steps.length);
}
check(['M31_L_integration.xisf','M31_R_masterLight.xisf','M31_G_stack.xisf','M31_B_stack.xisf','M31_Ha_stack.xisf'], 'Galaxy', 'HaLRGB', /Galaxy/, 30);
check(['M31_HaOIIILRGB_master.xisf'], 'Galaxy', 'HaOIIILRGB', /Galaxy/, 30);
check(['M51_RGB_stack.xisf'], 'Galaxy', 'RGB', /Galaxy/, 12);
check(['M51_OSC_stack.xisf'], 'Galaxy', 'OSC', /Galaxy/, 12);
check(['Rosette_SII_stack.xisf','Rosette_Ha_stack.xisf','Rosette_OIII_stack.xisf'], 'Emission', 'SHO', /SHO/, 25);
check(['Rosette_SII_stack.xisf','Rosette_Ha_stack.xisf','Rosette_OIII_stack.xisf','Rosette_RGB_stack.xisf'], 'Emission', 'SHO + RGB stars', /SHO/, 25);
check(['Veil_Ha_stack.xisf','Veil_OIII_stack.xisf'], 'SNR', 'HOO', /HOO/, 25);
check(['Veil_H-alpha_stack.xisf','Veil_O-III_stack.xisf'], 'SNR', 'HOO', /HOO/, 25);
check(['Veil_Ha_stack.xisf','Veil_OIII_stack.xisf','Veil_RGB_stack.xisf'], 'SNR', 'HaOIIIRGB', /broadband/, 19);
check(['Rosette_OSC_stack.xisf','Rosette_DualBand_stack.xisf'], 'Emission', 'OSC + dual band', /Emission/, 15);
check(['NGC_7000_OSC_L-eXtreme_stack.xisf'], 'Emission', 'OSC + dual band', /Emission/, 15);
check(['Rosette_DualBand_stack.xisf'], 'Emission', 'Dual-band HOO', /HOO/, 25);
check(['M31_HaRGB_stack.xisf'], 'Galaxy', 'HaRGB', /Galaxy/, 15);
check(['M31_HaOIIIRGB_stack.xisf'], 'Galaxy', 'HaOIIIRGB', /Galaxy/, 15);
check(['M78_L_stack.xisf','M78_R_stack.xisf','M78_G_stack.xisf','M78_B_stack.xisf'], 'Dust', 'LRGB', /Dust/, 30);
check(['UnknownTarget_RGB_stack.xisf'], 'Unknown', 'RGB', /unconfirmed/, 14);
function checkOrder(names, ids) {
  const result = workflow(names);
  const steps = Array.from(result.steps, step => step.id);
  let last = -1;
  for (const id of ids) {
    const index = steps.indexOf(id);
    assert.ok(index > last, `${names[0]}: ${id} is missing or out of order`);
    last = index;
  }
  return result;
}
checkOrder(['M31_LRGB_stack.xisf'], ['galaxy-4','galaxy-15','galaxy-17','lab-combine']);
checkOrder(['M78_LRGB_stack.xisf'], ['dust-4','dust-14','l-stretch','lab-combine']);
checkOrder(['Unknown_LRGB_stack.xisf'], ['color-3','color-9','l-stretch','lab-combine']);
const mixed = checkOrder(['M31_HaOIIILRGB_stack.xisf'],
  ['galaxy-4','ha-subtract','ha-stretch','oiii-subtract','oiii-stretch','galaxy-15','galaxy-17','nb-rgb-blend','lab-combine']);
assert.match(mixed.steps.find(step => step.id === 'lab-combine').detail, /enable only L\*/);
assert.ok(!mixed.steps.some(step => ['galaxy-24','galaxy-25','galaxy-26'].includes(step.id)));
checkOrder(['M31_HaRGB_stack.xisf'], ['color-3','ha-subtract','ha-stretch','color-9','nb-rgb-blend']);
checkOrder(['M42_HaOIIIRGB_stack.xisf'], ['color-3','ha-subtract','ha-stretch','oiii-subtract','oiii-stretch','nb-rgb-blend']);
assert.equal(evalIn('wnTarget("NGC_7000_Ha_masterLight_EXPOSURE-300.00s_BIN-1_6248x4176_Gain-100_Offset-50.xisf")'), 'NGC 7000');
assert.equal(evalIn('wnTarget("Sh_2-240_OIII_900s_2x2_9576x6388_stack.fits")'), 'Sh 2 240');
assert.equal(evalIn('wnTarget("masterLight_BIN-1_6248x4176_EXPOSURE-300.00s_FILTER-Ha_mono_autocrop.xisf")'), '');
assert.equal(evalIn('wnTarget("masterLight_BIN-1_6248x4176_EXPOSURE-300.00s_FILTER-NoFilter_RGB_autocrop.xisf")'), '');
assert.equal(evalIn('wnTarget("M31_Ha_masterLight_mono_AutoCrop.xisf")'), 'M31');
assert.equal(evalIn('wnTarget("masterLight_FILTER-Antlia-3nm-Ha_mono_OBJECT-NGC_7000_autocrop.xisf")'), 'NGC 7000');
context.template = {format:'WorkflowNavigator',version:1,name:'Custom test',
  steps:[{id:'step-a',title:'Inspect',detail:'Use STF',lane:0},{id:'step-b',title:'Stretch',detail:'Use GHS',lane:1}]};
assert.deepEqual(JSON.parse(JSON.stringify(evalIn('wnValidateCustom(JSON.parse(JSON.stringify(template)))'))), context.template);
assert.throws(() => evalIn('wnValidateCustom({format:"WorkflowNavigator",version:1,name:"Empty",steps:[]})'), /needs 1/);
assert.equal(evalIn('wnProgressKey({key:"m31"},{templateId:"custom-test",family:"Name one"})'),
  evalIn('wnProgressKey({key:"m31"},{templateId:"custom-test",family:"Renamed"})'));
assert.equal(evalIn('wnIsStack("M31_R_masterLight.xisf")'), true);
assert.equal(evalIn('wnIsStack("M31_R_cal.fits")'), false);
assert.equal(evalIn('wnTarget("M31_HaOIIILRGB_master.xisf")'), 'M31');
assert.equal(evalIn('wnTarget("NGC_7000_Ha_stack.xisf")'), 'NGC 7000');
assert.equal(evalIn('wnTarget("Rosette_OSC_L-eXtreme_stack.xisf")'), 'Rosette');
assert.equal(evalIn('wnTargetKey("AndromedaGalaxy")'), evalIn('wnTargetKey("M31")'));
assert.equal(evalIn('WN_GUIDES.galaxy.length + WN_GUIDES.sho.length + WN_GUIDES.hoo.length + WN_GUIDES.dust.length'), 119);
context.ImageWindow = { windows: [
  { isNull:false, filePath:'/work/M31_L_stack.xisf', mainView:{isNull:false, id:'M31_L', image:{isColor:false}} },
  { isNull:false, filePath:'/work/AndromedaGalaxy_RGB_stack.xisf', mainView:{isNull:false, id:'Andromeda_RGB', image:{isColor:true}} }
] };
const groups = evalIn('wnCollect("")');
assert.equal(groups.length, 1);
assert.equal(groups[0].files.length, 2);
assert.equal(groups[0].type, 'Galaxy');
assert.equal(evalIn('wnCombination(wnCollect("")[0].channels)'), 'LRGB');
assert.ok(evalIn('wnSkyDistance(359.9, 0, 0.1, 0)') < 0.201);
context.field = {ra:10.68, dec:41.27, radius:1, objectName:'M31'};
context.catalogData = [
  'main_id\totype\tra\tdec\tgaldim_majaxis\trefs\tpath\tdescription\tmatch_id',
  '"M  31"\t"AGN"\t10.68\t41.27\t199.53\t13836\t"G > AGN"\t"Active Galaxy Nucleus"\t"M 31"',
  '"M  32"\t"GiG"\t10.67\t40.86\t3.38\t2254\t"G > GiG"\t"Galaxy"\t',
  '"Bad identifier"\t"SNR"\t82\t40\t10\t800\t"ISM > SNR"\t"Supernova remnant"\t"Bad identifier"'
].join('\n');
const ranking = evalIn('wnRankCatalog(wnParseCatalog(catalogData, true), field)');
assert.equal(ranking.length, 2);
assert.equal(ranking[0].name, 'M 31');
assert.equal(ranking[0].kind, 'Galaxy');
assert.equal(evalIn('wnCatalogKind({path:"* > Ev* > PN", type:"PN"})'), 'Planetary nebula');
assert.equal(evalIn('wnCatalogKind({path:"Cl* > GlC", type:"GlC"})'), 'Star cluster');
assert.equal(evalIn('wnCatalogKind({path:"ISM > Cld > GNe > RNe", type:"RNe"})'), 'Dust');
assert.match(evalIn('wnCatalogQuery(field,[])'), /CIRCLE\('ICRS',10\.6800000,41\.2700000/);
assert.match(evalIn('wnCatalogQuery(field,wnCatalogNames(["M31"]))'), /i\.id IN \('M 31'\)/);
context.openStack = {
  hasAstrometricSolution:true,
  keywords:[{name:'OBJECT',value:"'M 31'"}],
  mainView:{image:{width:100,height:100,isColor:true}},
  imageToCelestial:(x,y) => ({x:(359.9 + (x-50)*0.004 + 360)%360,y:(y-50)*0.004})
};
const fieldFromStack = evalIn('wnFindField([{name:"integration",window:openStack}])');
assert.ok(Math.abs(fieldFromStack.ra - 359.9) < 0.00001);
assert.equal(fieldFromStack.objectName, 'M 31');
assert.equal(fieldFromStack.channels[0], 'OSC');
assert.ok(fieldFromStack.radius > 0.25 && fieldFromStack.radius < 0.3);
let closed = 0;
context.ImageWindow.open = (path, id, hints, copy) => {
  assert.equal(path, '/work/master_RGB.xisf');
  assert.equal(copy, true);
  return [{...context.openStack, forceClose:() => { ++closed; }}];
};
assert.equal(evalIn('wnFindField([{name:"master_RGB.xisf",path:"/work/master_RGB.xisf"}]).objectName'), 'M 31');
assert.equal(closed, 1);
context.manualGroup = {key:'unlabeled', target:'Unlabeled', type:'Unknown', catalogKind:'Planetary nebula', channels:{SII:true,Ha:true,OIII:true}};
assert.equal(evalIn('wnBuildWorkflow(manualGroup,"Auto","auto").family'), 'SHO Emission Nebula');
assert.equal(evalIn('wnBuildWorkflow(manualGroup,"Auto","hoo").family'), 'HOO Emission');
assert.equal(evalIn('wnBuildWorkflow(manualGroup,"Auto","galaxy").steps[0].id'), 'confirm-inputs');
assert.equal(evalIn('wnBuildWorkflow(manualGroup,"Auto","broadband").family'), 'Broadband / OSC');
assert.equal(evalIn('wnBuildWorkflow(manualGroup,"Auto","dust").family'), 'IFN / Dust / Reflection');
assert.equal(evalIn('wnBuildWorkflow(manualGroup,"Auto","auto").kind'), 'Planetary nebula');
context.workspaceGroups = [
  {key:'m31',files:[{window:{mainView:{id:'M31_L'}}}]},
  {key:'m51',files:[{window:{mainView:{id:'M51_Ha'}}}]}
];
assert.equal(evalIn('wnWorkspaceGroupIndex(workspaceGroups,"M51_Ha","m31")'), 1);
assert.equal(evalIn('wnWorkspaceGroupIndex(workspaceGroups,"unrelated","m51")'), 1);
context.pin = {key:'progress/m31/lrgb',title:'Galaxy / LRGB',target:'M31',combo:'HaLRGB',
  stages:[{id:'ha',title:'Prepare Ha',detail:'Start from linear stacks'}]};
context.pinView = {isNull:false,mainView:{isNull:false,id:'Checklist_m31',image:{isColor:true},
  propertyValue:id => id === 'WorkflowNavigator:Checklist' ? JSON.stringify(context.pin) : null}};
assert.equal(evalIn('wnReadPin(pinView).key'), context.pin.key);
context.ImageWindow.windows.push(context.pinView);
assert.equal(evalIn('wnPinWindow("progress/m31/lrgb").mainView.id'), 'Checklist_m31');
assert.equal(evalIn('wnCollect("").length'), 1, 'Pinned card must not become a source image');
assert.equal(evalIn('wnReadPin(null)'), null);

function openView(id, path, isColor, current = [], initial = [], keywords = []) {
  const processes = ids => ids.map(process => ({processId:() => process}));
  return {isNull:false, filePath:path, keywords, mainView:{id, isNull:false, image:{isColor},
    processing:processes(current), initialProcessing:processes(initial)}};
}
context.ImageWindow.windows = [
  openView('Ha', '/work/masterLight_FILTER-Ha_mono_autocrop.xisf', false),
  openView('OIII', '/work/masterLight_FILTER-OIII_mono_autocrop.xisf', false),
  openView('SII', '/elsewhere/masterLight_FILTER-SII_mono_autocrop.xisf', false),
  openView('RGB', '/named/masterLight_FILTER-NoFilter_RGB.xisf', true, [], [], [{name:'OBJECT', value:"'M 31'"}])
];
assert.equal(evalIn('wnCollect("").length'), 3);
assert.equal(evalIn('wnCollect("").find(group => group.key == "unnamed//work/").target'), '');
assert.equal(evalIn('wnChannelList(wnCollect("").find(group => group.key == "unnamed//work/").channels).join(", ")'), 'Ha, OIII');
assert.equal(evalIn('wnCollect("").find(group => group.key == "m31").target'), 'M 31');

context.ImageWindow.windows = [
  openView('M31_L', '/work/M31_L_masterLight_mono_autocrop.xisf', false, ['GeneralizedHyperbolicStretch']),
  openView('M31_RGB_clone', '', true, ['StarXTerminator'], ['SpectrophotometricColorCalibration']),
  openView('M51_RGB', '', true, ['GeneralizedHyperbolicStretch', 'LocalHistogramEqualization'])
];
context.pin = evalIn('var g = wnCollect("").find(group => group.key == "m31"); wnChecklistPayload(g, wnBuildWorkflow(g, "Auto"))');
assert.equal(context.pin.key, 'progress/m31/galaxylrgb');
settings.set('WorkflowNavigator/v1/progress/m31monoautocrop/galaxylrgb', '{"galaxy-1":true,"galaxy-12":false}');
assert.equal(evalIn('wnStepChecked(wnLoadProgress(pin.key, pin.previousKeys), "galaxy-1")'), true);
assert.equal(evalIn('wnSyncProgress(pin, wnLoadProgress(pin.key, pin.previousKeys))'), true);
assert.deepEqual(JSON.parse(settings.get('WorkflowNavigator/v1/' + context.pin.key)),
  {'galaxy-1':true, 'galaxy-12':false, 'galaxy-9':true});
assert.equal(evalIn('wnSyncProgress(pin, wnLoadProgress(pin.key))'), false);
assert.equal(evalIn('wnStepChecked(wnLoadProgress(pin.key), "galaxy-15")'), false, 'Luminance is not the RGB stretch');
assert.equal(evalIn('wnStepChecked(wnLoadProgress(pin.key), "galaxy-22")'), false, 'Other targets do not supply evidence');
settings.set('WorkflowNavigator/v1/progress/damaged', 'null');
assert.equal(evalIn('wnStepChecked(wnLoadProgress("progress/damaged"), "constructor")'), false);

const imageRecord = new Map();
context.Font = function(){ this.height = 12; this.ascent = 9; this.width = text => text.length * 7; };
context.Bitmap = function(width, height){ this.width = width; this.height = height; };
context.Brush = context.Pen = function(){};
context.Graphics = function(){
  this.fillRect = this.drawRect = this.drawLine = this.end = function(){};
  this.drawText = (x, y, label) => imageRecord.set(y, label);
};
context.UndoFlag_NoSwapFile = 0;
const openWindows = context.ImageWindow.windows;
context.ImageWindow = function(width, height, n, bits, real, color, id) {
  let property;
  this.mainView = {id, isNull:false, image:{width, height, isColor:color, blend:() => {}},
    setPropertyValue:(name, value) => { property = value; return true; }, propertyValue:() => property,
    beginProcess:() => {}, endProcess:() => {}};
  this.show = this.bringToFront = this.fitWindow = () => {};
  openWindows.push(this);
};
context.ImageWindow.windows = openWindows;
const card = evalIn('wnShowPin(pin, wnLoadProgress(pin.key), true)');
assert.equal(imageRecord.get(45), '2 / ' + context.pin.stages.length + ' complete');
assert.equal(evalIn('wnReadPin(wnPinWindow(pin.key)).checkedStages.includes("galaxy-9")'), true);
assert.equal(evalIn('wnShowPin(pin, wnLoadProgress(pin.key), false)'), card);
context.ImageWindow.windows.push(openView('M31_RGB_starless', '', true, ['GeneralizedHyperbolicStretch']));
assert.equal(evalIn('var progress = wnLoadProgress(pin.key); wnSyncProgress(pin, progress); wnShowPin(pin, progress, false)'), card);
assert.equal(imageRecord.get(45), '3 / ' + context.pin.stages.length + ' complete');
assert.equal(evalIn('wnStepChecked(wnLoadProgress(pin.key), "galaxy-16")'), false, 'One stretch is not a second pass');

context.customPin = {key:'progress/m31/custom-test', stages:[
  {id:'step-first',title:'First GHS pass'}, {id:'step-second',title:'Second GHS pass'},
  {id:'step-stars',title:'Run Star X Terminator'}, {id:'step-starnet',title:'Run StarNet'},
  {id:'step-qc',title:'Final check'}
]};
assert.equal(evalIn('wnSyncProgress(customPin, wnLoadProgress(customPin.key))'), true);
assert.deepEqual(JSON.parse(settings.get('WorkflowNavigator/v1/' + context.customPin.key)), {'step-stars':true});
console.log('Workflow Navigator classifier, workflow, and checklist tests passed.');
