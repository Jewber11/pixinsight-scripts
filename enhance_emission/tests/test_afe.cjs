const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const path=process.argv[2]||require('path').join(__dirname,'..','AdaptiveFaintEmission_v3.js');
const source=fs.readFileSync(path,'utf8');
const api={console:{show(){},writeln(){},abortEnabled:false,abortRequested:false},processEvents(){},
 Rect:function(x0,y0,x1,y1){Object.assign(this,{x0,y0,x1,y1});},UndoFlag_NoSwapFile:0};
vm.createContext(api);vm.runInContext(source.split('/* UI ')[0].replace(/^#.*$/gm,''),api);
class Image{
 constructor(w,h,data,n=3){this.width=w;this.height=h;this.numberOfChannels=n;this.isColor=n===3;this.data=data||new Float64Array(w*h*n);}
 getSamples(out,r,c){out.length=0;for(let y=r.y0;y<r.y1;y++)for(let x=r.x0;x<r.x1;x++)out.push(this.data[(y*this.width+x)*this.numberOfChannels+c]);}
 setSamples(a,r,c){let i=0;for(let y=r.y0;y<r.y1;y++)for(let x=r.x0;x<r.x1;x++)this.data[(y*this.width+x)*this.numberOfChannels+c]=a[i++];}
}
let windows=[];
api.ImageWindow=function(w,h,n,bits,floats,color,id){this.bitsPerSample=bits;this.isFloatSample=floats;
 this.mainView={image:new Image(w,h,null,n),id,beginProcess(){},endProcess(){}};
 this.setResolution=()=>{};this.show=()=>{};this.forceClose=()=>{this.closed=true;};windows.push(this);};
api.ImageWindow.windowById=id=>windows.find(w=>w.mainView.id===id)||{isNull:true};
let checks=0;function check(ok,label){assert.ok(ok,label);checks++;}
function field(){
 const w=256,h=192,a=new Float64Array(w*h*3);let seed=1;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const base=.17+.07*x/w+.04*y/h,noise=(random()-.5)*.002;
  let r=base+.012+.01*y/h+noise,g=base+noise,b=base+.003+noise;
  const faint=Math.exp(-((x-62)**2/500+(y-110)**2/380));
  const ha=Math.exp(-((x-116)**2/140+(y-83)**2/100));
  const oiii=Math.exp(-((x-187)**2/170+(y-122)**2/150));
  r+=.050*faint+.30*ha;g+=.015*faint+.055*ha+.14*oiii;
  b+=.020*faint+.07*ha+.14*oiii;
  if((x-40)**2+(y-45)**2<25){r=.92;g=.91;b=.90;}
  a.set([r,g,b],(y*w+x)*3);
 }return new Image(w,h,a);
}
const im=field(),original=im.data.slice(),a=api.afeAnalyze(im),config=api.afePreset(0),d=api.afeDerived(a,config);
check(d.background.enabled&&d.background.target<d.background.median,'adaptive sky target below measured sky');
check(d.background.nx>1&&d.background.ny>1,'spatial background grid');
check(d.haStart<d.haFull&&d.oiiiStart<d.oiiiFull,'measured red/cyan thresholds');
check(d.haRedGain>0&&d.haBlueReduction>0,'measured red deepening gains');
check(d.starStart<d.starFull&&d.skyFadeStart<d.skyFadeEnd,'star and sky transitions');
check(d.faintStart<d.faintFull&&d.faintFull<d.faintFade&&d.faintFade<d.protectFrom,'faint band');
const whole=api.afeStructureMap(im,0,im.height,d);
for(let y=0;y<im.height;y+=9){const end=Math.min(im.height,y+9),tile=api.afeStructureMap(im,y,end,d);
 for(let i=0;i<tile.faint.length;i++){
  check(Math.abs(tile.faint[i]-whole.faint[y*im.width+i])<1e-7,'faint structure tile boundary');
  check(Math.abs(tile.full[i]-whole.full[y*im.width+i])<1e-7,'full structure tile boundary');
  check(Math.abs(tile.broadRed[i]-whole.broadRed[y*im.width+i])<1e-7,'diffuse structure tile boundary');
  check(Math.abs(tile.localY[i]-whole.localY[y*im.width+i])<1e-7,'luminance tile boundary');
 }}
const bgMap=api.afeBackgroundMap(0,im.height,im.width,d.background),bp={};
for(const [x,y] of [[0,0],[20,160],[80,30],[125,100],[255,191]]){
 api.afeBackgroundAt(d.background,x,y,bp);const i=y*im.width+x;
 check(Math.abs(bp.r-bgMap.r[i])<1e-7&&Math.abs(bp.g-bgMap.g[i])<1e-7&&Math.abs(bp.b-bgMap.b[i])<1e-7,'background interpolation');
}
const win={mainView:{id:'source',image:im},bitsPerSample:64,isFloatSample:true};
api.AFE_TILE_PIXELS=2500;config.makeMasks=true;
const result=api.afeRun(win,config,a);
check(windows.length===14,'thirteen diagnostics plus result');
function pixel(image,x,y){return image.data.subarray((y*image.width+x)*3,(y*image.width+x)*3+3);}
const skyIn=pixel(im,20,165),skyOut=pixel(result.mainView.image,20,165);
const haIn=pixel(im,116,83),haOut=pixel(result.mainView.image,116,83);
const faintIn=pixel(im,62,110),faintOut=pixel(result.mainView.image,62,110);
const oIn=pixel(im,187,122),oOut=pixel(result.mainView.image,187,122);
const starIn=pixel(im,40,45),starOut=pixel(result.mainView.image,40,45);
const luminance=x=>api.afeLuminance(...x),redEx=x=>x[0]-(x[1]+x[2])/2;
check(luminance(skyOut)<luminance(skyIn),'modeled sky darkened');
check(Math.abs(redEx(skyOut))<Math.abs(redEx(skyIn)),'red sky cast reduced');
check(haOut.every((v,i)=>v===haIn[i]),'bright main red structure exact');
check(redEx(faintOut)>redEx(faintIn),'faint red structure gains contrast');
check(faintOut[2]/faintOut[0]<faintIn[2]/faintIn[0],'faint red hue deepens');
check(faintOut[0]>faintIn[0],'diffuse faint red signal lifted');
check(oOut[1]>=oIn[1]*.9&&oOut[2]>=oIn[2]*.9,'cyan filament retained');
check(starOut.every((v,i)=>v===starIn[i]),'bright star core exact');
check(im.data.every((v,i)=>v===original[i]),'input unchanged');
for(const v of result.mainView.image.data)check(Number.isFinite(v)&&v>=0&&v<=1,'finite bounded output');
const again=api.afeRun(win,config,a);
check(result.mainView.image.data.every((v,i)=>v===again.mainView.image.data[i]),'repeatable output');
const noTone=api.afePreset(3),noToneD=api.afeDerived(a,noTone);
check(noToneD.skyDarkness===0&&noToneD.haStrength===0,'faint-only preset disables new stages');
const p={};api.afePixel(.15,.09,.10,d,1,p,.05,.05,.04,.10,1,.20,.18,.17,0);
check(p.r===.15&&p.g===.09&&p.b===.10,'white exclusion protects all stages');
const isolated={...d,skyDarkness:0,brightnessGain:0,redGain:0,nativeGain:0,
 blueRedGain:0,greenCyanGain:0,blueCyanGain:0,haRedGain:0};
const neutral={};
api.afePixel(.20,.20,.20,isolated,0,neutral,.06,.06,.08,.20,1,.20,.20,.20,0);
check(neutral.r===.20&&neutral.g===.20&&neutral.b===.20,
 'broad red neighborhood cannot paint neutral source pixel');
api.afePixel(.20,.20,.20,{...isolated,haRedGain:.5},0,
 neutral,.06,.06,.08,.20,1,.18,.20,.20,-.02);
check(neutral.r===.20&&neutral.g===.20&&neutral.b===.20,
 'negative sky-color plane cannot paint neutral source pixel');
const sourceHue={...isolated,keepHue:true,haRedGain:.5,haStrength:1};
const hueOut={};
api.afePixel(.25,.18,.19,sourceHue,0,hueOut,.06,.06,.08,.20,1,.20,.18,.18,0);
check(hueOut.r===.25&&hueOut.g===.18&&hueOut.b===.19,
 'keep source hue disables red-only gains');
const strongRed={...isolated,haRedGain:.5,haStrength:1};
const strongOut={};
api.afePixel(.52,.20,.22,strongRed,0,strongOut,.06,.06,.08,.30,1,
 .20,.18,.18,0);
check(strongOut.r===.52&&strongOut.g===.20&&strongOut.b===.22,
 'already-strong red midtone protected from extra saturation');
const scaled=new Image(im.width,im.height,Float64Array.from(im.data,v=>v*.4));
const sd=api.afeDerived(api.afeAnalyze(scaled),api.afePreset(0));
check(Math.abs(sd.background.target/d.background.target-.4)<1e-8,'sky target follows source exposure');
check(Math.abs(sd.haStart/d.haStart-.4)<1e-8,'red threshold follows source exposure');
const gw=128,gh=96,gdata=new Float64Array(gw*gh*3);
for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){
 const base=.16+.07*x/gw+.04*y/gh,cast=.008+.016*y/gh,i=(y*gw+x)*3;
 gdata[i]=base+cast;gdata[i+1]=base;gdata[i+2]=base+.003;
}
const gradient=new Image(gw,gh,gdata),gwin={mainView:{id:'smooth_gradient',image:gradient},bitsPerSample:64,isFloatSample:true};
const gout=api.afeRun(gwin,api.afePreset(0),api.afeAnalyze(gradient)).mainView.image;
for(const [x,y] of [[8,8],[40,20],[90,40],[20,80],[112,88]]){
 const i=(y*gw+x)*3,inp=gradient.data.subarray(i,i+3),out=gout.data.subarray(i,i+3);
 check(luminance(out)<=luminance(inp)+1e-12,'smooth gradient not brightened');
 check(redEx(out)<=redEx(inp)+.005,'smooth red gradient not mistaken for diffuse emission');
}
const cw=128,ch=96,cdata=new Float64Array(cw*ch*3);
for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
 const base=.19+.025*x/cw,cyan=.24*Math.exp(-((x-70)**2/220+(y-44)**2/150));
 cdata.set([base,base+cyan,base+cyan],(y*cw+x)*3);
}
const cyanOnly=new Image(cw,ch,cdata),cyanAnalysis=api.afeAnalyze(cyanOnly);
const cyanDerived=api.afeDerived(cyanAnalysis,api.afePreset(0));
check(cyanDerived.diffuseRedGain===0,'cyan-only source has no false diffuse-red gain');
const cyanWin={mainView:{id:'cyan_only',image:cyanOnly},bitsPerSample:64,isFloatSample:true};
const cyanOut=api.afeRun(cyanWin,api.afePreset(0),cyanAnalysis).mainView.image;
const core=cyanOut.data.subarray((44*cw+70)*3,(44*cw+70)*3+3);
check(core[0]<core[1]&&core[0]<core[2],'cyan-only emission remains cyan');
for(const v of [0,.2,1]){
 const flat=new Image(8,8,new Float64Array(8*8*3).fill(v));const aa=api.afeAnalyze(flat),dd=api.afeDerived(aa,api.afeBaseConfig());
 const ss=api.afeStructureMap(flat,0,8,dd),bb=api.afeBackgroundMap(0,8,8,dd.background),cc=api.afeContextMap(0,8,8,dd.context),o={};
 api.afePixel(v,v,v,dd,0,o,ss.faint[0],ss.full[0],ss.broadRed[0],ss.localY[0],cc[0],bb.r[0],bb.g[0],bb.b[0],bb.plane[0]);
 check(o.r===v&&o.g===v&&o.b===v,'flat neutral no-op');
}
im.data[77]=NaN;assert.throws(()=>api.afeAnalyze(im),/finite RGB/);checks++;
im.data[77]=original[77];const clean=api.afeAnalyze(im);im.data[100]=Infinity;windows=[];
assert.throws(()=>api.afeRun(win,config,clean),/Invalid source sample/);check(windows.every(w=>w.closed),'invalid source closes partial output');
console.log('PASS',checks,'checks: adaptive background, source-proportional faint red, no painted neutral pixels, smooth-gradient rejection, cyan/star protection, deterministic native tiles, exposure scaling, exclusion, flat/invalid input.');
