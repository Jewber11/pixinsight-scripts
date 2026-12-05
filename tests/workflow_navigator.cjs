const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const guide = fs.readFileSync('workflow_navigator/guide_data.jsh', 'utf8');
const astrometry = fs.readFileSync('workflow_navigator/astrometry.jsh', 'utf8');
const script = fs.readFileSync('workflow_navigator/WorkflowNavigator.js', 'utf8')
  .split('function WorkflowNavigatorDialog()')[0]
  .split('\n').filter(line => !line.startsWith('#')).join('\n');
const context = vm.createContext({ console });
vm.runInContext(guide + '\n' + astrometry + '\n' + script, context);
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
check(['Veil_Ha_stack.xisf','Veil_OIII_stack.xisf','Veil_RGB_stack.xisf'], 'SNR', 'HaOIIIRGB', /HOO/, 25);
check(['Rosette_OSC_stack.xisf','Rosette_DualBand_stack.xisf'], 'Emission', 'OSC + dual band', /Emission/, 15);
check(['NGC_7000_OSC_L-eXtreme_stack.xisf'], 'Emission', 'OSC + dual band', /Emission/, 15);
check(['Rosette_DualBand_stack.xisf'], 'Emission', 'Dual-band HOO', /HOO/, 25);
check(['M31_HaRGB_stack.xisf'], 'Galaxy', 'HaRGB', /Galaxy/, 15);
check(['M31_HaOIIIRGB_stack.xisf'], 'Galaxy', 'HaOIIIRGB', /Galaxy/, 15);
check(['M78_L_stack.xisf','M78_R_stack.xisf','M78_G_stack.xisf','M78_B_stack.xisf'], 'Dust', 'LRGB', /Dust/, 30);
check(['UnknownTarget_RGB_stack.xisf'], 'Unknown', 'RGB', /unconfirmed/, 14);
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
console.log('Workflow Navigator classifier and workflow tests passed.');
