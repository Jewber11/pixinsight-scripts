#include <pjsr/Sizer.jsh>
#include <pjsr/DataType.jsh>
#include <pjsr/TextAlign.jsh>
#include "guide_data.jsh"
#include "astrometry.jsh"

#feature-id    Sam's Scripts > Workflow Navigator
#feature-info  Interactive flowcharts and persistent checklists with stack detection, astrometric object identification, and manual workflow selection.

/* Workflow Navigator: guidance and tracking only; it never processes images. */
var WN_KEY = "WorkflowNavigator/v1/";
var WN_EXT = /\.(xisf|fits?|fts|tiff?)$/i;
var WN_STACK = /(^|[_ .-])(masterlight|master_light|integration|integrated|stack|stacked|drizzle|drizzled)([_ .-]|$)/i;
var WN_IGNORE = /(^|[_ .-])(bias|dark|flat|calibration|rejection|weight|mask|preview|stars|starless)([_ .-]|$)/i;
var WN_GALAXIES = /^(m31|m33|m51|m63|m64|m65|m66|m74|m81|m82|m83|m87|m101|m104|m106|m109|m110|ngc224|ngc598|ngc3031|ngc3034|ngc5194|ngc5457|andromeda|pinwheel|whirlpool|triangulum|bodes|cigar|sombrero|blackeye|sunflower)$/i;
var WN_SNR = /^(veil|cygnusloop|simeis147|sh2-240|sh2240|ic443|jellyfish|v830|snr)$/i;
var WN_DUST = /^(ifn|cirrus|dust|darknebula|reflection|m78|pleiades|m45|iris|ngc7023|witchhead|barnard|molecularcloud)$/i;
var WN_EMISSION = /^(nebula|emission|rosette|heart|soul|northamerica|pelican|eagle|lagoon|trifid|orion|m42|m8|m16|m17|m20|ngc7000|ic1805|ic1848|sh2|sh2-)/i;
var WN_CHANNELS = ["L", "R", "G", "B", "Ha", "OIII", "SII", "RGB", "OSC", "Dual"];
var WN_TYPES = ["Auto", "Galaxy", "Emission", "SNR", "Dust", "Planetary nebula", "Star cluster", "Star", "Other", "Unknown"];
var WN_ROUTES = [
   ["auto", "Auto (recommended)"], ["galaxy", "Galaxy"], ["dust", "IFN / Dust / Reflection"],
   ["sho", "SHO Emission Nebula"], ["hoo", "HOO / Supernova Remnant"], ["broadband", "Broadband / OSC"]
];

function wnRead( key )
{
   try { return Settings.read( WN_KEY + key, DataType_UCString ) || ""; }
   catch ( e ) { return ""; }
}
function wnWrite( key, value )
{
   try { Settings.write( WN_KEY + key, DataType_UCString, String( value ) ); }
   catch ( e ) { console.warningln( "Workflow Navigator settings: " + e ); }
}
function wnBase( path )
{
   return String( path ).replace( /\\/g, "/" ).split( "/" ).pop().replace( WN_EXT, "" );
}
function wnTokens( name )
{
   return wnBase( name ).split( /[^A-Za-z0-9]+/ ).filter( function( x ){ return x.length > 0; } );
}
function wnChannel( token )
{
   var t = token.toUpperCase();
   if ( t == "L" || t == "LUM" || t == "LUMINANCE" ) return "L";
   if ( t == "R" || t == "RED" ) return "R";
   if ( t == "G" || t == "GREEN" ) return "G";
   if ( t == "B" || t == "BLUE" ) return "B";
   if ( t == "HA" || t == "HALPHA" || t == "HΑ" ) return "Ha";
   if ( t == "OIII" || t == "O3" || t == "OXYGEN" ) return "OIII";
   if ( t == "SII" || t == "S2" || t == "SULFUR" || t == "SULPHUR" ) return "SII";
   if ( t == "RGB" ) return "RGB";
   if ( t == "OSC" || t == "COLOR" || t == "COLOUR" ) return "OSC";
   if ( t == "DUALBAND" || t == "DUONARROWBAND" || t == "DUO" || t == "DB" || t == "LEXTREME" || t == "LENHANCE" ) return "Dual";
   return "";
}
function wnExtractChannels( name )
{
   var tokens = wnTokens( name ), found = {}, i, j, c, t;
   var dualFilterName = /(?:^|[_ .-])L[-_ ]?(?:EXTREME|ENHANCE)(?:[_ .-]|$)/i.test( name );
   for ( i = 0; i < tokens.length; ++i )
   {
      t = tokens[i].toUpperCase();
      if ( t == "H" && i + 1 < tokens.length && /^ALPHA$/i.test( tokens[i+1] ) ) found.Ha = true;
      if ( t == "O" && i + 1 < tokens.length && /^III$/i.test( tokens[i+1] ) ) found.OIII = true;
      if ( t == "S" && i + 1 < tokens.length && /^II$/i.test( tokens[i+1] ) ) found.SII = true;
      if ( t == "ONESHOTCOLOR" || t == "ONECOLOR" ) found.OSC = true;
      if ( dualFilterName && t == "L" && i + 1 < tokens.length && /^(EXTREME|ENHANCE)$/i.test( tokens[i+1] ) ) continue;
      c = wnChannel( t );
      if ( c ) found[c] = true;
      if ( t == "LRGB" ) { found.L = true; found.RGB = true; }
      if ( t == "SHO" || t == "HOS" ) { found.SII = true; found.Ha = true; found.OIII = true; }
      if ( t == "HOO" ) { found.Ha = true; found.OIII = true; }
      if ( t == "HSO" ) { found.Ha = true; found.SII = true; found.OIII = true; }
      // Composite file labels such as HaOIIILRGB, HaLRGB, HaRGB, OSCDualBand.
      if ( /^(HA|HALPHA)(OIII|O3)?(LRGB|RGB)$/.test( t ) )
      {
         found.Ha = true;
         if ( t.indexOf( "OIII" ) >= 0 || t.indexOf( "O3" ) >= 0 ) found.OIII = true;
         if ( t.indexOf( "LRGB" ) >= 0 ) found.L = true;
         found.RGB = true;
      }
      if ( /^(OSC|RGB)(DUALBAND|DUO|DB)$/.test( t ) ) { found.OSC = true; found.Dual = true; }
   }
   if ( dualFilterName ) found.Dual = true;
   if ( found.Dual ) { found.Ha = true; found.OIII = true; }
   var result = [];
   for ( j = 0; j < WN_CHANNELS.length; ++j ) if ( found[WN_CHANNELS[j]] ) result.push( WN_CHANNELS[j] );
   return result;
}
function wnTarget( name )
{
   var tokens = wnTokens( name ), parts = [], i, t, u;
   for ( i = 0; i < tokens.length; ++i )
   {
      t = tokens[i]; u = t.toUpperCase();
      if ( wnChannel( t ) || /^(H|ALPHA|O|III|S|II|LRGB|SHO|HOO|HSO|HOS|ONESHOTCOLOR|ONECOLOR|MASTER|MASTERLIGHT|LIGHT|INTEGRATION|INTEGRATED|STACK|STACKED|DRIZZLE|DRIZZLED|CROP|GRAD|BXT|NXT|SXT|SPCC|LINEAR|FINAL|CAL|REGISTERED|REGISTER|REJECTION|WEIGHT|STARS|STARLESS|DUALBAND|DUO|DB|EXTREME|ENHANCE|RAW|EDIT|EDITED|PROCESS|PROCESSED|V[0-9]+)$/i.test( t ) ) continue;
      if ( /^(HA|HALPHA)(OIII|O3)?(LRGB|RGB)$/.test( u ) || /^(OSC|RGB)(DUALBAND|DUO|DB)$/.test( u ) ) continue;
      if ( /^[0-9]+(S|SEC|M|MIN|H|HR|X)$/i.test( t ) || /^\d{6,}$/.test( t ) || /^(19|20)\d{2}$/.test( t ) && (i == 0 || !/^(NGC|IC|M|SH2)$/i.test( tokens[i-1] )) ) continue;
      parts.push( t );
   }
   return parts.length ? parts.join( " " ) : "Untitled target";
}
function wnCanonical( s ) { return s.toLowerCase().replace( /[^a-z0-9]/g, "" ); }
function wnTargetKey( s )
{
   var key = wnCanonical( s );
   if ( key == "m31" || key == "ngc224" || key == "andromeda" || key == "andromedagalaxy" ) return "m31";
   if ( key == "m33" || key == "ngc598" || key == "triangulum" || key == "triangulumgalaxy" ) return "m33";
   if ( key == "m51" || key == "ngc5194" || key == "whirlpool" || key == "whirlpoolgalaxy" ) return "m51";
   return key;
}
function wnType( target, channels )
{
   var joined = wnCanonical( target ), tokens = wnTokens( target ), i;
   for ( i = 0; i < tokens.length; ++i )
   {
      if ( WN_SNR.test( tokens[i] ) ) return "SNR";
      if ( WN_DUST.test( tokens[i] ) ) return "Dust";
      if ( WN_GALAXIES.test( tokens[i] ) || /galax(y|ies)/i.test( tokens[i] ) ) return "Galaxy";
      if ( WN_EMISSION.test( tokens[i] ) ) return "Emission";
   }
   if ( WN_SNR.test( joined ) || /veil|cygnusloop|supernovaremnant|simeis147/i.test( joined ) ) return "SNR";
   if ( WN_DUST.test( joined ) ) return "Dust";
   if ( WN_GALAXIES.test( joined ) || /galaxy|andromeda/i.test( joined ) ) return "Galaxy";
   if ( WN_EMISSION.test( joined ) ) return "Emission";
   if ( channels.indexOf( "SII" ) >= 0 && channels.indexOf( "Ha" ) >= 0 ) return "Emission";
   if ( channels.indexOf( "Ha" ) >= 0 && channels.indexOf( "OIII" ) >= 0 ) return "Emission";
   return "Unknown";
}
function wnIsStack( name )
{
   return WN_EXT.test( name ) && WN_STACK.test( name ) && !WN_IGNORE.test( name );
}
function wnScanDirectory( dir, depth, out )
{
   if ( !dir || depth > 4 || !File.directoryExists( dir ) ) return;
   var f = new FileFind;
   if ( !f.begin( dir + "/*" ) ) return;
   do
   {
      var name = f.name;
      if ( name == "." || name == ".." ) continue;
      var path = dir.replace( /\/$/, "" ) + "/" + name;
      if ( f.isDirectory )
      {
         if ( !/^(calibrated|registered|raw|lights|darks|flats|bias|logs|cache)$/i.test( name ) )
            wnScanDirectory( path, depth + 1, out );
      }
      else if ( wnIsStack( name ) || depth == 0 && WN_EXT.test( name ) && !WN_IGNORE.test( name ) && wnExtractChannels( name ).length > 0 )
         out.push( { name:name, path:path, source:"file" } );
   } while ( f.next() );
   f.end();
}
function wnScanOpen( out )
{
   var windows = ImageWindow.windows;
   for ( var i = 0; i < windows.length; ++i )
   {
      var w = windows[i];
      if ( !w || w.isNull || !w.mainView || w.mainView.isNull ) continue;
      var path = w.filePath || "", name = path ? wnBase( path ) : w.mainView.id;
      if ( !name || WN_IGNORE.test( name ) ) continue;
      var channels = wnExtractChannels( name );
      if ( channels.length == 0 && w.mainView.image.isColor ) channels = ["OSC"];
      if ( channels.length == 0 && !w.hasAstrometricSolution && !wnIsStack( path ) ) continue;
      out.push( { name:name, path:path, source:"open", channels:channels, window:w } );
   }
}
function wnCollect( directory )
{
   var files = [], groups = Object.create( null ), seen = Object.create( null ), i, f, target, key, ch, j;
   wnScanOpen( files );
   wnScanDirectory( directory, 0, files );
   for ( i = 0; i < files.length; ++i )
   {
      f = files[i];
      if ( f.path && seen[f.path] ) continue;
      if ( f.path ) seen[f.path] = true;
      ch = f.channels || wnExtractChannels( f.name );
      target = wnTarget( f.name ); key = wnTargetKey( target );
      if ( target == "Untitled target" )
         key += "/" + (f.path || f.name);
      if ( !groups[key] ) groups[key] = { target:target, key:key, channels:{}, files:[] };
      groups[key].files.push( f );
      for ( j = 0; j < ch.length; ++j ) groups[key].channels[ch[j]] = true;
   }
   var result = [];
   for ( key in groups )
   {
      groups[key].type = wnType( groups[key].target, wnChannelList( groups[key].channels ) );
      result.push( groups[key] );
   }
   result.sort( function( a, b ){ return a.target.toLowerCase() < b.target.toLowerCase() ? -1 : 1; } );
   return result;
}
function wnChannelList( map )
{
   var a = [];
   for ( var i = 0; i < WN_CHANNELS.length; ++i ) if ( map[WN_CHANNELS[i]] ) a.push( WN_CHANNELS[i] );
   return a;
}
function wnHasColor( c ) { return !!(c.RGB || c.OSC || (c.R && c.G && c.B)); }
function wnCombination( c )
{
   var color = wnHasColor( c ), prefix = c.OSC ? "OSC" : c.RGB && !(c.R && c.G && c.B) ? "RGB" : "RGB";
   if ( c.OSC && c.Dual ) return "OSC + dual band";
   if ( c.Dual && !color ) return "Dual-band HOO";
   if ( color && c.SII && c.Ha && c.OIII ) return "SHO + RGB stars";
   if ( color )
   {
      if ( c.L && c.Ha && c.OIII ) return "HaOIIILRGB";
      if ( c.L && c.Ha ) return "HaLRGB";
      if ( c.L ) return "LRGB";
      if ( c.Ha && c.OIII ) return "HaOIIIRGB";
      if ( c.Ha ) return c.OSC ? "OSC + Ha" : "HaRGB";
      return prefix;
   }
   if ( c.SII && c.Ha && c.OIII ) return "SHO";
   if ( c.Ha && c.OIII ) return "HOO";
   if ( c.Ha ) return "Ha only";
   return wnChannelList( c ).join( " + " ) || "No channels";
}
function wnStep( id, title, detail, lane )
{
   return { id:id, title:title, detail:detail, lane:lane || 0 };
}
function wnGuide( key )
{
   var source = WN_GUIDES[key], rows = [];
   for ( var i = 0; i < source.length; ++i ) rows.push( wnStep( source[i].id, source[i].title, source[i].detail ) );
   return rows;
}
function wnDrop( rows, ids )
{
   return rows.filter( function( s ){ return ids.indexOf( s.id ) < 0; } );
}
function wnInsertAfter( rows, id, added )
{
   for ( var i = 0; i < rows.length; ++i ) if ( rows[i].id == id ) { rows.splice( i + 1, 0, added ); return; }
   rows.push( added );
}
function wnColorSteps( kind, c )
{
   var rows = [
      wnStep( "color-1", "Inspect stacked masters", "Open each stack with STF. Check registration, gradients, halos, clipping, walking noise and integration artifacts. Keep the data linear." ),
      wnStep( "color-2", "Crop and align consistently", "Use one DynamicCrop instance for every master. Verify that all channels remain registered." ),
      wnStep( "color-3", "Build the linear color image", c.OSC ? "Use the debayered, integrated OSC color stack as the broadband base." : "Use ChannelCombination for R, G and B, or the existing integrated RGB stack." ),
      wnStep( "color-4", "Solve and correct gradients", "Run ImageSolver and flux calibration if using MGC. Inspect the gradient model; do not subtract real faint signal. Use GradientCorrection or conservative DBE when appropriate." ),
      wnStep( "color-5", "BXT Correct Only, then SPCC", "Run BlurXTerminator Correct Only before SpectrophotometricColorCalibration. Use valid astrometry and the correct filter/camera response data when available." ),
      wnStep( "color-6", "Main BXT on linear color", "Apply modest star and nonstellar sharpening. Inspect at full resolution for rings, hard edges and invented detail." ),
      wnStep( "color-7", "Separate stars", "Run StarXTerminator while linear with Generate Star Image on and Unscreen off. Keep the star layer for later recombination." ),
      wnStep( "color-8", "Denoise the starless image", "Run NoiseXTerminator after BXT. Preserve real low-frequency structure; inspect faint regions before accepting the result." ),
      wnStep( "color-9", "Stretch in controlled GHS passes", "First pass reveals faint real signal. Reset GHS, then use a gentler midtone pass. Keep bright cores below clipping." ),
      wnStep( "color-10", "Build protection and faint-signal masks", "Use RangeSelection masks for bright structures and faint real signal. Smooth masks enough to avoid selecting background noise." ),
      wnStep( "color-11", "Blend a deep branch if useful", "Duplicate base and deep starless images. Push faint signal only on the deep branch, then blend through a bright-structure mask." ),
      wnStep( "color-12", "Apply restrained local contrast", "Use large-scale LHE for broad structure and small-scale LHE only where signal is reliable. Skip if edges become crunchy." ),
      wnStep( "color-13", "Stretch and recombine stars", "Stretch the saved stars gently, retain color and avoid clipped cores. Recombine with screen blending: 1-(1-starless)*(1-stars)." ),
      wnStep( "color-14", "Final color, background and QC", "Use CurvesTransformation conservatively. Preserve faint signal above zero. Inspect at 25%, 50%, 100% and 200% for BXT/SXT artifacts and noise." )
   ];
   if ( kind == "Galaxy" )
   {
      rows[9].detail += " Protect the galaxy nucleus and build a separate outer-halo mask.";
      rows[10].detail += " Blend deep outer arms and halo back into the base image without changing the core.";
   }
   if ( kind == "Dust" )
   {
      rows[3].detail += " For IFN or reflection fields, use very conservative MGC scales and reject any model containing dust.";
      rows[7].detail += " Keep low-frequency denoising particularly weak so cirrus is retained.";
   }
   if ( kind == "SNR" || kind == "Emission" )
   {
      rows[9].detail += " Make a confidence mask for faint coherent emission and protect bright filaments.";
   }
   if ( c.Dual || c.Ha || c.OIII || c.SII )
   {
      wnInsertAfter( rows, "color-3", wnStep( "color-nb", "Extract and align emission channels", c.Dual ? "From the dual-band stack, extract H-alpha and OIII with your chosen channel-extraction method. Register both to the OSC base; inspect cross-talk and halos." : "Register the H-alpha/OIII/SII masters to the broadband base and inspect each separately. Keep narrowband channels linear until combination.", 1 ) );
      wnInsertAfter( rows, "color-12", wnStep( "color-mix", "Blend emission into broadband", "Continuum-subtract H-alpha against the red broadband channel before adding it. Blend OIII only where its signal is coherent. Start with subtle masked contributions and inspect star color and background.", 1 ) );
   }
   return rows;
}
function wnBuildWorkflow( group, objectType, route )
{
   var c = group.channels;
   var kind = objectType == "Auto" ? group.catalogKind || group.type : objectType;
   var color = wnHasColor( c ), emission = kind == "Emission" || kind == "Planetary nebula", rows, family, missing = "";
   var manual = route && route != "auto";
   if ( route == "galaxy" || !manual && kind == "Galaxy" && c.L && color )
   {
      rows = color && !c.L ? wnColorSteps( "Galaxy", c ) : wnGuide( "galaxy" );
      family = color && !c.L ? "Galaxy / broadband" : "Galaxy / LRGB";
      if ( !color ) missing = "Provide a broadband RGB or OSC stack, or R, G and B masters. The LRGB guide also uses a luminance master.";
      if ( c.RGB || c.OSC )
         for ( var gi = 0; gi < rows.length; ++gi ) if ( rows[gi].id == "galaxy-4" )
         {
            rows[gi].title = "Validate the linear RGB stack";
            rows[gi].detail = "The RGB/OSC stack is already combined. Keep it linear, verify alignment with L, and continue with astrometric solving and gradient correction.";
         }
      if ( !c.Ha ) rows = wnDrop( rows, ["galaxy-25", "galaxy-26"] );
      if ( c.OIII && family == "Galaxy / LRGB" ) wnInsertAfter( rows, c.Ha ? "galaxy-26" : "galaxy-24", wnStep( "galaxy-oiii", "Optional OIII enhancement", "Register OIII to the broadband image. Use a smooth emission mask and a restrained contribution to blue/green; keep broadband star color and background intact.", 1 ) );
   }
   else if ( route == "dust" || !manual && kind == "Dust" && color && c.L )
   {
      rows = color && !c.L ? wnColorSteps( "Dust", c ) : wnGuide( "dust" );
      family = color && !c.L ? "Dust / broadband" : "IFN / Dust / Reflection";
      if ( !color ) missing = "Provide a broadband RGB or OSC stack, or R, G and B masters. Use a separate luminance master for the LRGB stages.";
      if ( c.RGB || c.OSC )
         for ( var di = 0; di < rows.length; ++di ) if ( rows[di].id == "dust-4" )
         {
            rows[di].title = "Validate the linear RGB stack";
            rows[di].detail = "The RGB/OSC stack is already combined. Keep it linear and align L separately before conservative gradient correction.";
         }
   }
   else if ( route == "sho" || !manual && c.SII && c.Ha && c.OIII && (emission || kind == "Unknown") )
   {
      rows = wnGuide( "sho" ); family = "SHO Emission Nebula";
      if ( !(c.SII && c.Ha && c.OIII) ) missing = "Check that SII, H-alpha and OIII are available before building SHO. Extract H-alpha and OIII first if using dual-band data.";
      if ( !(c.R && c.G && c.B) && !c.RGB && !c.OSC ) rows = wnDrop( rows, ["sho-22"] );
      else rows = wnDrop( rows, ["sho-23"] );
   }
   else if ( route == "hoo" || !manual && c.Ha && c.OIII && (kind == "SNR" || !color || emission && !c.Dual) )
   {
      rows = wnGuide( "hoo" ); family = kind == "SNR" ? "HOO / Supernova Remnant" : "HOO Emission";
      if ( !(c.Ha && c.OIII) ) missing = "Provide H-alpha and OIII masters or a dual-band stack before building HOO.";
      if ( c.Dual ) rows.unshift( wnStep( "dual-extract", "Extract H-alpha and OIII", "Extract separate H-alpha and OIII channels from the dual-band OSC integration. Inspect cross-talk and halos, then align the extracted linear channels before following the HOO stages." ) );
      if ( !(c.R && c.G && c.B) && !c.RGB && !c.OSC ) rows = wnDrop( rows, ["hoo-23"] );
      if ( !c.SII ) rows = wnDrop( rows, ["hoo-22"] );
   }
   else if ( route == "broadband" || color )
   {
      rows = wnColorSteps( manual ? "Unknown" : kind, c );
      family = manual ? "Broadband / OSC" : kind == "Unknown" ? "Broadband / object unconfirmed" : kind + " / broadband";
      if ( !color ) missing = "Provide a broadband RGB or OSC stack, or R, G and B masters.";
   }
   else
   {
      rows = [wnStep( "incomplete-1", "Inspect available masters", "The detected files do not form a complete color combination. Confirm target and channel names; add the missing stacks, then rescan." ),
              wnStep( "incomplete-2", "Choose a processing route", "For SHO, provide SII/H-alpha/OIII. For HOO, provide H-alpha/OIII. For RGB, provide R/G/B, RGB or OSC. Luminance is optional." )];
      family = "Incomplete channel set";
   }
   if ( missing ) rows.unshift( wnStep( "confirm-inputs", "Confirm workflow inputs", missing ) );
   if ( family != "Incomplete channel set" )
      rows.push( wnStep( "finish-export", "Save and export", "Save the final full-resolution XISF with processing history. Export a presentation TIFF or JPEG copy after final quality control; keep the linear masters and working branches." ) );
   // Optional stages from the guides remain visible; the user decides whether to use them.
   for ( var i = 0; i < rows.length; ++i )
      if ( /optional|star|halo|deep|mask|blend|luminance|sii|oiii/i.test( rows[i].title ) ) rows[i].lane = 1;
   return { family:family, kind:kind, combo:wnCombination( c ), steps:rows };
}
function wnProgressKey( group, workflow )
{
   return "progress/" + encodeURIComponent( group.key || wnTargetKey( group.target ) ) + "/" + wnCanonical( workflow.family );
}
function wnLoadProgress( key )
{
   try { return JSON.parse( wnRead( key ) || "{}" ); } catch ( e ) { return {}; }
}
function wnShort( s, max ) { return s.length > max ? s.substr( 0, max - 1 ) + "..." : s; }

function WorkflowNavigatorDialog()
{
   this.__base__ = Dialog;
   this.__base__();
   this.windowTitle = "Workflow Navigator";
   this.groups = [];
   this.group = null;
   this.workflow = null;
   this.progress = {};
   this.selected = 0;
   this.directory = wnRead( "directory" );
   this.status = new Label( this );
   this.status.text = "Scanning open images and saved project folder...";
   this.status.minWidth = 900;

   this.directoryEdit = new Edit( this );
   this.directoryEdit.text = this.directory;
   this.directoryEdit.toolTip = "Optional project folder. Scans stacked/master-light/integration image filenames up to four levels deep.";
   var browse = new PushButton( this ); browse.text = "Browse";
   browse.onClick = function()
   {
      var d = new GetDirectoryDialog;
      d.caption = "Select a project folder containing stacked images";
      if ( this.dialog.directoryEdit.text ) d.directory = this.dialog.directoryEdit.text;
      if ( d.execute() ) { this.dialog.directoryEdit.text = d.directory; this.dialog.scan(); }
   };
   var scan = new PushButton( this ); scan.text = "Rescan";
   scan.onClick = function(){ this.dialog.scan(); };
   var filesButton = new PushButton( this ); filesButton.text = "Files";
   filesButton.onClick = function()
   {
      if ( !this.dialog.group ) return;
      var lines = [];
      var files = this.dialog.group.files;
      for ( var i = 0; i < files.length; ++i )
         lines.push( (i + 1) + ". " + files[i].name + " [" + (files[i].channels || wnExtractChannels( files[i].name )).join( ", " ) + "]" );
      new MessageBox( lines.join( "\n" ), "Detected source images" ).execute();
   };
   var folderRow = new HorizontalSizer; folderRow.spacing = 5;
   var folderLabel = new Label( this ); folderLabel.text = "Stack folder:";
   folderRow.add( folderLabel ); folderRow.add( this.directoryEdit, 100 ); folderRow.add( browse ); folderRow.add( scan ); folderRow.add( filesButton );

   this.targetCombo = new ComboBox( this ); this.targetCombo.minWidth = 280;
   this.targetCombo.onItemSelected = function( index ){ this.dialog.chooseTarget( index ); };
   this.typeCombo = new ComboBox( this );
   for ( var i = 0; i < WN_TYPES.length; ++i ) this.typeCombo.addItem( WN_TYPES[i] );
   this.typeCombo.onItemSelected = function(){ this.dialog.renderWorkflow(); };
   this.routeCombo = new ComboBox( this );
   this.routeCombo.toolTip = "Choose a workflow directly. The override is saved for this target. Select Auto to return to the recommendation.";
   for ( i = 0; i < WN_ROUTES.length; ++i ) this.routeCombo.addItem( WN_ROUTES[i][1] );
   this.routeCombo.onItemSelected = function( index )
   {
      var dialog = this.dialog;
      if ( !dialog.group || dialog.restoringSelection || !WN_ROUTES[index] ) return;
      wnWrite( "route/" + encodeURIComponent( dialog.group.key ), WN_ROUTES[index][0] );
      dialog.renderWorkflow();
   };
   this.workflowLabel = new Label( this ); this.workflowLabel.minWidth = 360;
   var targetRow = new HorizontalSizer; targetRow.spacing = 7;
   var targetLabel = new Label( this ); targetLabel.text = "Target:";
   var typeLabel = new Label( this ); typeLabel.text = "Object:";
   var routeLabel = new Label( this ); routeLabel.text = "Workflow:";
   targetRow.add( targetLabel ); targetRow.add( this.targetCombo );
   targetRow.add( typeLabel ); targetRow.add( this.typeCombo );
   targetRow.add( routeLabel ); targetRow.add( this.routeCombo, 100 );

   this.catalogCheck = new CheckBox( this );
   this.catalogCheck.text = "Identify with SIMBAD";
   this.catalogCheck.toolTip = "Use a saved astrometric solution. Sends sky coordinates and a possible object identifier to SIMBAD.";
   this.catalogCheck.checked = wnRead( "catalogEnabled" ) != "off";
   this.catalogCheck.onCheck = function( checked )
   {
      wnWrite( "catalogEnabled", checked ? "on" : "off" );
      var dialog = this.dialog;
      if ( dialog.group && !checked ) dialog.group.catalogKind = "";
      dialog.renderWorkflow();
      dialog.queueCatalog();
   };
   this.catalogLabel = new Label( this );
   this.catalogLabel.useRichText = false;
   var catalogRow = new HorizontalSizer; catalogRow.spacing = 8;
   catalogRow.add( this.catalogCheck ); catalogRow.add( this.catalogLabel, 100 );
   var owner = this;
   this.catalogTimer = new Timer;
   this.catalogTimer.interval = 0.1;
   this.catalogTimer.periodic = false;
   this.catalogTimer.onTimeout = function(){ owner.identifyTarget(); };

   this.chart = new ScrollBox( this );
   this.chart.setMinSize( 500, 420 );
   this.chart.autoScroll = false;
   this.chart.viewport.backgroundColor = 0xFF17212B;
   this.chart.viewport.onPaint = function(){ owner.paintChart(); };
   this.chart.viewport.onMousePress = function( x, y, button ) { return owner.clickChart( x, y, button ); };
   this.chart.viewport.onResize = function(){ owner.updateChartRange(); };
   this.checklist = new TreeBox( this );
   this.checklist.setMinSize( 430, 420 );
   this.checklist.numberOfColumns = 1;
   this.checklist.headerVisible = true;
   this.checklist.setHeaderText( 0, "Checklist — check each completed stage" );
   this.checklist.onNodeClicked = function( node )
   {
      if ( !node ) return;
      this.dialog.selectStep( node._wnIndex );
   };
   this.checklist.onNodeUpdated = function( node )
   {
      if ( !node || !this.dialog.workflow ) return;
      var step = this.dialog.workflow.steps[node._wnIndex];
      this.dialog.progress[step.id] = node.checked;
      this.dialog.saveProgress(); this.dialog.updateCount(); this.dialog.chart.viewport.update();
   };
   var center = new HorizontalSizer; center.spacing = 8;
   center.add( this.chart, 55 ); center.add( this.checklist, 45 );

   this.detailTitle = new Label( this ); this.detailTitle.text = "Select a stage for guidance";
   this.detail = new TextBox( this ); this.detail.readOnly = true;
   this.detail.setMinHeight( 175 );
   var close = new PushButton( this ); close.text = "Close";
   close.onClick = function(){ this.dialog.ok(); };
   var foot = new HorizontalSizer; foot.addStretch(); foot.add( close );
   this.sizer = new VerticalSizer; this.sizer.margin = 10; this.sizer.spacing = 7;
   this.sizer.add( folderRow ); this.sizer.add( targetRow ); this.sizer.add( catalogRow );
   this.sizer.add( this.workflowLabel ); this.sizer.add( this.status );
   this.sizer.add( center, 100 ); this.sizer.add( this.detailTitle ); this.sizer.add( this.detail ); this.sizer.add( foot );
   this.resize( 1090, 800 );
   this.scan();
}
WorkflowNavigatorDialog.prototype = new Dialog;

WorkflowNavigatorDialog.prototype.scan = function()
{
   this.directory = this.directoryEdit.text.replace( /^\s+|\s+$/g, "" );
   if ( this.directory && !File.directoryExists( this.directory ) )
   {
      new MessageBox( "Stack folder does not exist: " + this.directory, "Workflow Navigator" ).execute();
      return;
   }
   wnWrite( "directory", this.directory );
   var oldTarget = this.group ? this.group.key : "";
   var active = ImageWindow.activeWindow, activeID = active && !active.isNull ? active.mainView.id : "";
   this.restoringSelection = true;
   this.groups = wnCollect( this.directory );
   this.targetCombo.clear();
   for ( var i = 0; i < this.groups.length; ++i )
   {
      var item = this.groups[i];
      var name = item.target == "Untitled target" ? item.files[0].name : item.target;
      this.targetCombo.addItem( wnShort( name, 40 ) + "  [" + wnCombination( item.channels ) + "]" );
   }
   if ( !this.groups.length )
   {
      this.group = null; this.workflow = null; this.checklist.clear(); this.chart.viewport.update();
      this.catalogTimer.stop();
      this.catalogLabel.text = "";
      this.routeCombo.enabled = this.typeCombo.enabled = false;
      this.restoringSelection = false;
      this.workflowLabel.text = "No stacks detected";
      this.status.text = "Open stacked masters or select a folder, then Rescan. Filenames should include a target and channel.";
      this.detail.text = "Examples: M31_L_integration.xisf, M31_R_masterLight.xisf, Veil_Ha_stack.xisf, Rosette_OSC_stack.xisf.";
      return;
   }
   this.routeCombo.enabled = this.typeCombo.enabled = true;
   var index = 0;
   for ( i = 0; i < this.groups.length; ++i )
   {
      var group = this.groups[i];
      if ( group.key == oldTarget || !oldTarget && activeID && group.files.some( function( file )
           { return file.window && file.window.mainView.id == activeID; } ) )
         index = i;
   }
   this.targetCombo.currentItem = index;
   this.restoringSelection = false;
   this.chooseTarget( index );
};
WorkflowNavigatorDialog.prototype.chooseTarget = function( index )
{
   if ( this.restoringSelection || index < 0 || index >= this.groups.length ) return;
   this.group = this.groups[index];
   this.restoringSelection = true;
   this.typeCombo.currentItem = 0;
   var saved = wnRead( "route/" + encodeURIComponent( this.group.key ) );
   var routeIndex = WN_ROUTES.map( function( entry ){ return entry[0]; } ).indexOf( saved );
   this.routeCombo.currentItem = Math.max( 0, routeIndex );
   this.restoringSelection = false;
   this.renderWorkflow();
   this.queueCatalog();
};
WorkflowNavigatorDialog.prototype.queueCatalog = function()
{
   this.catalogTimer.stop();
   this.catalogLabel.toolTip = "";
   if ( !this.group ) return;
   if ( !this.catalogCheck.checked )
      this.catalogLabel.text = "Using filenames and channels";
   else
   {
      this.catalogLabel.text = "Checking for a saved astrometric solution...";
      this.catalogTimer.start();
   }
};
WorkflowNavigatorDialog.prototype.identifyTarget = function()
{
   var group = this.group;
   if ( !group || !this.catalogCheck.checked ) return;
   if ( typeof group.field == "undefined" ) group.field = wnFindField( group.files );
   var field = group.field;
   if ( !field )
   {
      this.catalogLabel.text = "No saved astrometric solution. Using filenames and channels.";
      return;
   }

   var fieldText = "RA " + field.ra.toFixed( 5 ) + "°, Dec " + field.dec.toFixed( 5 ) + "° from " + field.file;
   this.catalogLabel.toolTip = fieldText;
   for ( var i = 0; i < field.channels.length; ++i )
      group.channels[field.channels[i]] = true;
   if ( !group.catalogResult )
   {
      try { group.catalogResult = wnLookupField( field, group.target ); }
      catch ( e )
      {
         this.catalogLabel.text = "Solved field found. SIMBAD is unavailable. Using filenames and channels.";
         console.warningln( "Workflow Navigator: " + e );
         this.renderWorkflow();
         return;
      }
   }
   var result = group.catalogResult;
   if ( !result.match )
      this.catalogLabel.text = "Solved field found. No confident catalog match.";
   else
   {
      var candidate = result.match;
      if ( !result.ambiguous ) group.catalogKind = candidate.kind;
      var description = candidate.description || candidate.kind;
      this.catalogLabel.text = wnShort( (result.ambiguous ? "Ambiguous field · possible match " : "SIMBAD · ")
         + candidate.name + " (" + description + ")", 115 );
      this.catalogLabel.toolTip = this.catalogLabel.text + "\n" + fieldText;
   }
   this.renderWorkflow();
};
WorkflowNavigatorDialog.prototype.renderWorkflow = function()
{
   if ( !this.group || this.restoringSelection ) return;
   var type = WN_TYPES[this.typeCombo.currentItem] || "Auto";
   var route = (WN_ROUTES[this.routeCombo.currentItem] || WN_ROUTES[0])[0];
   this.workflow = wnBuildWorkflow( this.group, type, route );
   this.progressKey = wnProgressKey( this.group, this.workflow );
   this.progress = wnLoadProgress( this.progressKey );
   this.workflowLabel.text = (route == "auto" ? "" : "Manual · ") + this.workflow.family + "  |  " + this.workflow.combo;
   this.checklist.clear();
   for ( var i = 0; i < this.workflow.steps.length; ++i )
   {
      var s = this.workflow.steps[i], n = new TreeBoxNode( this.checklist );
      n._wnIndex = i; n.checkable = true; n.checked = !!this.progress[s.id];
      n.setText( 0, (i + 1) + ". " + s.title );
   }
   this.updateChartRange();
   this.chart.verticalScrollPosition = 0;
   this.selectStep( 0 );
   this.updateCount();
};
WorkflowNavigatorDialog.prototype.saveProgress = function()
{
   wnWrite( this.progressKey, JSON.stringify( this.progress ) );
};
WorkflowNavigatorDialog.prototype.updateChartRange = function()
{
   if ( this.workflow )
      this.chart.setVerticalScrollRange( 0, Math.max( 0, this.workflow.steps.length * 68 + 25 - this.chart.viewport.height ) );
};
WorkflowNavigatorDialog.prototype.updateCount = function()
{
   var done = 0, s = this.workflow.steps;
   for ( var i = 0; i < s.length; ++i ) if ( this.progress[s[i].id] ) ++done;
   var ch = wnChannelList( this.group.channels ).join( ", " );
   this.status.text = this.group.target + "  |  Detected: " + ch + "  |  Object: " + this.workflow.kind +
      "  |  " + done + "/" + s.length + " complete  |  " + this.group.files.length + " source image(s)";
};
WorkflowNavigatorDialog.prototype.selectStep = function( index )
{
   if ( !this.workflow || index < 0 || index >= this.workflow.steps.length ) return;
   this.selected = index;
   var s = this.workflow.steps[index];
   this.detailTitle.text = (index + 1) + ". " + s.title;
   this.detail.text = s.detail;
   var node = this.checklist.child( index );
   if ( node ) this.checklist.currentNode = node;
   this.chart.viewport.update();
};
WorkflowNavigatorDialog.prototype.clickChart = function( x, y, button )
{
   if ( !this.workflow ) return false;
   var index = Math.floor( (y + this.chart.verticalScrollPosition - 20) / 68 );
   if ( index < 0 || index >= this.workflow.steps.length ) return false;
   var s = this.workflow.steps[index], left = s.lane ? 72 : 22;
   if ( x < left || x > left + 430 ) return false;
   this.selectStep( index );
   if ( x < left + 39 )
   {
      this.progress[s.id] = !this.progress[s.id];
      this.checklist.child( index ).checked = !!this.progress[s.id];
      this.saveProgress(); this.updateCount(); this.chart.viewport.update();
   }
   return true;
};
WorkflowNavigatorDialog.prototype.paintChart = function()
{
   var v = this.chart.viewport, g = new Graphics( v );
   g.fillRect( 0, 0, v.width, v.height, new Brush( 0xFF17212B ) );
   if ( !this.workflow ) { g.end(); return; }
   var scroll = this.chart.verticalScrollPosition, steps = this.workflow.steps;
   for ( var i = 0; i < steps.length; ++i )
   {
      var s = steps[i], y = 20 + i * 68 - scroll;
      if ( y < -70 || y > v.height + 10 ) continue;
      var x = s.lane ? 72 : 22, w = Math.min( 430, v.width - x - 14 );
      if ( i > 0 )
      {
         var px = steps[i-1].lane ? 72 : 22;
         g.pen = new Pen( 0xFF6F879A, 2 );
         g.drawLine( px + 215, y - 18, x + 215, y );
         g.drawLine( x + 210, y - 6, x + 215, y );
         g.drawLine( x + 220, y - 6, x + 215, y );
      }
      var done = !!this.progress[s.id], chosen = i == this.selected;
      g.fillRect( x, y, x + w, y + 49, new Brush( chosen ? 0xFF2E5F80 : done ? 0xFF244B45 : 0xFF263746 ) );
      g.pen = new Pen( chosen ? 0xFF75C8F2 : done ? 0xFF78CC9A : 0xFF496479, 2 );
      g.drawRect( x, y, x + w, y + 49 );
      g.pen = new Pen( 0xFFE8F1F6 );
      g.drawText( x + 13, y + 30, done ? "[x]" : "[ ]" );
      g.drawText( x + 52, y + 30, (i + 1) + ". " + wnShort( s.title, 43 ) );
   }
   g.end();
};

function main()
{
   var d = new WorkflowNavigatorDialog;
   d.execute();
   d.catalogTimer.stop();
}
main();
