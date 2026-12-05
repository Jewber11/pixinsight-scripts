#include <pjsr/Sizer.jsh>
#include <pjsr/DataType.jsh>
#include <pjsr/TextAlign.jsh>
#include "guide_data.jsh"
#include "astrometry.jsh"
#include "custom_workflows.jsh"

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
   var clean = wnBase( name )
      .replace( /(?:^|[ _.-])(?:exposure(?:time)?|exp)[ _=-]*\d+(?:[.,]\d+)?(?:ms|s(?:ec)?|m(?:in)?|h(?:r)?)?(?=$|[ _.-])/gi, "_" )
      .replace( /(?:^|[ _.-])\d+(?:[.,]\d+)?\s*(?:ms|sec(?:onds?)?|s|min(?:utes?)?|m|hrs?|h)(?=$|[ _.-])/gi, "_" )
      .replace( /(?:^|[ _.-])(?:bin(?:ning)?[ _=-]*\d+(?:[x×]\d+)?|\d+[x×]\d+(?:px)?|\d+frames?|[0-9]{4}-[0-9]{2}-[0-9]{2})(?=$|[ _.-])/gi, "_" )
      .replace( /(?:^|[ _.-])(?:gain|offset|temp|width|height|subs)[ _=-]*-?\d+(?:[.,]\d+)?(?:px|c)?(?=$|[ _.-])/gi, "_" );
   var tokens = wnTokens( clean ), parts = [], i, t, u;
   for ( i = 0; i < tokens.length; ++i )
   {
      t = tokens[i]; u = t.toUpperCase();
      if ( wnChannel( t ) || /^(H|ALPHA|O|III|S|II|LRGB|SHO|HOO|HSO|HOS|ONESHOTCOLOR|ONECOLOR|MASTER|MASTERLIGHT|LIGHT|FILTER|INTEGRATION|INTEGRATED|STACK|STACKED|DRIZZLE|DRIZZLED|CROP|GRAD|BXT|NXT|SXT|SPCC|LINEAR|FINAL|CAL|REGISTERED|REGISTER|REJECTION|WEIGHT|STARS|STARLESS|DUALBAND|DUO|DB|EXTREME|ENHANCE|RAW|EDIT|EDITED|PROCESS|PROCESSED|V[0-9]+)$/i.test( t ) ) continue;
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
      wnStep( "color-3", "Build linear RGB", c.OSC ? "Use the debayered, integrated OSC color stack as the broadband base. Keep any L and narrowband masters separate." : "Use ChannelCombination in RGB mode for R, G and B, or use the existing integrated RGB stack. Keep any L and narrowband masters separate." ),
      wnStep( "color-4", "Solve and correct gradients", "Run ImageSolver and flux calibration if using MGC. Inspect the gradient model; do not subtract real faint signal. Use GradientCorrection or conservative DBE when appropriate." ),
      wnStep( "color-5", "BXT Correct Only, then SPCC", "Run BlurXTerminator Correct Only before SpectrophotometricColorCalibration. Use valid astrometry and the correct filter/camera response data when available." ),
      wnStep( "color-6", "Main BXT on linear color", "Apply modest star and nonstellar sharpening. Inspect at full resolution for rings, hard edges and invented detail." ),
      wnStep( "color-7", "Separate stars", "Run StarXTerminator while linear with Generate Star Image on and Unscreen off. Keep the star layer for later recombination." ),
      wnStep( "color-8", "Denoise the starless image", "Run NoiseXTerminator after BXT. Preserve real low-frequency structure; inspect faint regions before accepting the result." ),
      wnStep( "color-9", "Stretch RGB with GHS", "Start with RGB by itself. Use the first pass to reveal faint real signal. Reset GHS, then use a gentler midtone pass. Keep bright cores below clipping." ),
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
   return rows;
}

function wnAddBroadbandBranches( rows, c, guide )
{
   var rgbPreparation = guide == "galaxy" ? "galaxy-11" : guide == "dust" ? "dust-10" : "color-6";
   var linearRGBReady = guide == "galaxy" ? "galaxy-14" : guide == "dust" ? "dust-13" : "color-8";
   var blend = guide == "galaxy" ? "galaxy-23" : guide == "dust" ? "dust-23" : "color-12";
   var combineId = guide == "galaxy" ? "galaxy-24" : guide == "dust" ? "dust-24" : "";
   if ( combineId ) rows = wnDrop( rows, [combineId, "galaxy-25", "galaxy-26"] );

   if ( guide != "galaxy" && c.L )
   {
      wnInsertAfter( rows, rgbPreparation, wnStep( "l-prepare", "Process linear L separately",
         "Keep the luminance master aligned and identically cropped. Inspect gradient models for real dust or halos. Apply conservative BlurXTerminator while linear, then NoiseXTerminator if needed. Match the RGB star treatment before the final merge.", 1 ) );
      wnInsertAfter( rows, blend, wnStep( "l-stretch", "Stretch L separately",
         "Use GHS on the standalone luminance image. Protect highlights and preserve the faint background. Use RGB as a tonal reference while setting the independent L stretch.", 1 ) );
      blend = "l-stretch";
   }
   if ( guide == "dust" )
   {
      for ( var d = 0; d < rows.length; ++d )
         if ( /^dust-1[456]$/.test( rows[d].id ) ) rows[d].title += " on RGB";
   }

   var filters = [];
   if ( c.Ha ) filters.push( ["Ha", "H-alpha", "red"] );
   if ( c.OIII ) filters.push( ["OIII", "OIII", "green/blue continuum proxy"] );
   if ( c.SII ) filters.push( ["SII", "SII", "red"] );
   if ( filters.length )
   {
      wnInsertAfter( rows, linearRGBReady, wnStep( "nb-prepare", "Prepare linear emission masters",
         (c.Dual ? "Extract separate H-alpha and OIII images from the dual-band stack first. " : "") +
         "Use separate narrowband masters, not a finished combined color image. Register them to the linear RGB stack with StarAlignment as needed and match crop, background, and stellar PSF. Use ChannelExtraction in RGB mode on a saved, gradient-corrected, linear broadband clone with its stars intact. Use an independently calibrated continuum image if available.", 1 ) );
      var branch = "nb-prepare";
      for ( var i = 0; i < filters.length; ++i )
      {
         var filter = filters[i], id = filter[0].toLowerCase(), label = filter[1];
         wnInsertAfter( rows, branch, wnStep( id + "-subtract", "Continuum-subtract " + label,
            "On aligned linear data, use PixelMath with a matched " + filter[2] + " reference: " + filter[0] +
            "_line = " + filter[0] + "_linear - k*(continuum - background) - nbBackground. Fit k with unsaturated field stars and check residuals before clipping or stretching. Use a calibrated green/blue mix for OIII if needed and fit each filter independently. Seti Astro Automatic Continuum Subtraction can also estimate the subtraction. If it outputs a nonlinear map, use that as the stretched branch.", 1 ) );
         wnInsertAfter( rows, id + "-subtract", wnStep( id + "-stretch", "Stretch " + label + " separately",
            "Inspect the continuum-subtracted " + label + " map for star residuals, halos, noise, and coherent emission. If the map is still linear, use a gentle GHS stretch on this map alone. Set its background close to zero while preserving real faint emission. Keep this branch separate from RGB and any L master.", 1 ) );
         branch = id + "-stretch";
      }

      var red = c.Ha ? " + wHa*mHa*Ha_stretched" : "";
      if ( c.SII ) red += " + wS*mS*SII_stretched";
      var green = c.OIII ? " + wG*mO*OIII_stretched" : "";
      var blue = c.OIII ? " + wB*mO*OIII_stretched" : "";
      wnInsertAfter( rows, blend, wnStep( "nb-rgb-blend", "Blend emission into stretched RGB",
         "Use PixelMath on the stretched RGB with separate expressions for R, G and B. Use the aligned, stretched emission maps and define the weights as PixelMath symbols. Use smooth signal masks mHa, mS or mO as image identifiers (or substitute 1 to test a global blend). Start with low weights, turn off Rescale, and keep headroom to avoid clipping. Compare with the original RGB for background tint, star color, and masked transitions.\n\n" +
         "R: $T[0]" + red + "\nG: $T[1]" + green + "\nB: $T[2]" + blue +
         (c.L ? "\n\nKeep this enhanced RGB as the color target for the later L* merge." : ""), 1 ) );
      blend = "nb-rgb-blend";
   }
   if ( c.L || combineId )
      wnInsertAfter( rows, blend, wnStep( "lab-combine", "Add stretched L in CIE L*a*b*",
         "Extract a reference L* from the final RGB with ChannelExtraction in CIE L*a*b* and compare its background and highlights with the separately stretched L. Open ChannelCombination, select CIE L*a*b*, enable only L*, and select the stretched L as source. Apply to the existing RGB" +
         (filters.length ? " that already contains the emission blend" : "") +
         ". Leave a* and b* unchecked to retain that image's chrominance. To reduce the luminance contribution, use PixelMath to blend the stretched L with the extracted RGB L* before replacement. Inspect faint color and clipped highlights." ) );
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
      rows = wnAddBroadbandBranches( rows, c, family == "Galaxy / LRGB" ? "galaxy" : "color" );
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
      rows = wnAddBroadbandBranches( rows, c, family == "IFN / Dust / Reflection" ? "dust" : "color" );
   }
   else if ( route == "sho" || !manual && c.SII && c.Ha && c.OIII && (emission || kind == "Unknown") && !(c.L && color) )
   {
      rows = wnGuide( "sho" ); family = "SHO Emission Nebula";
      if ( !(c.SII && c.Ha && c.OIII) ) missing = "Check that SII, H-alpha and OIII are available before building SHO. Extract H-alpha and OIII first if using dual-band data.";
      if ( !(c.R && c.G && c.B) && !c.RGB && !c.OSC ) rows = wnDrop( rows, ["sho-22"] );
      else rows = wnDrop( rows, ["sho-23"] );
   }
   else if ( route == "hoo" || !manual && c.Ha && c.OIII && !color )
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
      if ( c.L && color ) family = manual || kind == "Unknown" ? "LRGB" : kind + " / LRGB";
      rows = wnAddBroadbandBranches( rows, c, "color" );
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
   return "progress/" + encodeURIComponent( group.key || wnTargetKey( group.target ) ) + "/" + (workflow.templateId || wnCanonical( workflow.family ));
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
   this.customWorkflows = wnLoadCustomLibrary();
   this.workspaceTarget = { target:"Custom workspace", key:"workspace/custom", channels:{}, type:"Unknown", files:[], placeholder:true };
   this.chartBoxes = [];
   this.group = null;
   this.workflow = null;
   this.progress = {};
   this.selected = 0;
   this.directory = wnRead( "directory" );
   this.status = new Label( this );
   this.status.text = "Scanning open images and saved project folder...";
   this.targetInfo = new Label( this );
   this.targetInfo.useRichText = false;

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
   this.routeCombo.onItemSelected = function( index )
   {
      var dialog = this.dialog;
      if ( !dialog.group || dialog.restoringSelection || !dialog.routes[index] ) return;
      dialog.setRoute( dialog.routes[index][0] );
   };
   this.workflowLabel = new Label( this );
   var customNew = new PushButton( this ); customNew.text = "New custom";
   customNew.onClick = function(){ this.dialog.editCustomWorkflow( false ); };
   this.customEdit = new PushButton( this ); this.customEdit.text = "Edit custom";
   this.customEdit.onClick = function(){ this.dialog.editCustomWorkflow( true ); };
   var customImport = new PushButton( this ); customImport.text = "Import JSON";
   customImport.onClick = function(){ this.dialog.importCustomWorkflow(); };
   this.customExport = new PushButton( this ); this.customExport.text = "Export JSON";
   this.customExport.onClick = function(){ this.dialog.exportCustomWorkflow(); };
   var customRow = new HorizontalSizer;
   customRow.spacing = 6;
   customRow.add( this.workflowLabel, 100 );
   customRow.add( customNew );
   customRow.add( this.customEdit );
   customRow.add( customImport );
   customRow.add( this.customExport );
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
   this.chart.setMinSize( 320, 325 );
   this.chart.autoScroll = false;
   this.chart.verticalTracking = true;
   this.chart.hideScrollBars( true, false );
   this.chart.onVerticalScrollPosUpdated = function(){ this.viewport.update(); };
   this.chart.viewport.onMouseWheel = function( x, y, delta )
   {
      var chart = owner.chart;
      chart.verticalScrollPosition = Math.max( 0, Math.min( chart.maxVerticalScrollPosition,
         chart.verticalScrollPosition - (delta > 0 ? 1 : -1)*Math.max( 34, Math.round( Math.abs( delta )/2 )) ) );
      return true;
   };
   this.chart.viewport.backgroundColor = 0xFF17212B;
   this.chart.viewport.onPaint = function(){ owner.paintChart(); };
   this.chart.viewport.onMousePress = function( x, y, button ) { return owner.clickChart( x, y, button ); };
   this.chart.viewport.onResize = function(){ owner.updateChartRange(); };
   this.checklist = new TreeBox( this );
   this.checklist.setMinSize( 330, 325 );
   this.checklist.numberOfColumns = 1;
   this.checklist.headerVisible = true;
   this.checklist.setHeaderText( 0, "Checklist — check each completed stage" );
   this.checklist.onNodeClicked = function( node )
   {
      if ( !node ) return;
      this.dialog.selectStep( node._wnIndex, true );
   };
   this.checklist.onNodeUpdated = function( node )
   {
      if ( !node || !this.dialog.workflow || this.dialog.buildingChecklist ) return;
      var step = this.dialog.workflow.steps[node._wnIndex];
      if ( !step ) return;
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
   this.sizer.add( folderRow ); this.sizer.add( targetRow ); this.sizer.add( this.targetInfo ); this.sizer.add( catalogRow );
   this.sizer.add( customRow ); this.sizer.add( this.status );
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
      this.targetCombo.addItem( wnShort( item.target, 42 ) + "  [" + wnCombination( item.channels ) + "]" );
   }
   if ( !this.groups.length )
   {
      this.targetCombo.addItem( this.workspaceTarget.target );
      this.targetCombo.currentItem = 0;
      this.targetCombo.enabled = false;
      this.restoringSelection = false;
      this.chooseTarget( 0 );
      return;
   }
   this.targetCombo.enabled = true;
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
   if ( this.restoringSelection || index < 0 || (this.groups.length && index >= this.groups.length) ) return;
   this.group = this.groups[index] || this.workspaceTarget;
   this.restoringSelection = true;
   this.typeCombo.currentItem = 0;
   this.restoringSelection = false;
   this.refreshRoutes( wnRead( "route/" + encodeURIComponent( this.group.key ) ) );
   this.renderWorkflow();
   this.queueCatalog();
};
WorkflowNavigatorDialog.prototype.queueCatalog = function()
{
   this.catalogTimer.stop();
   this.catalogLabel.toolTip = "";
   if ( !this.group || this.group.placeholder )
   {
      this.catalogLabel.text = "";
      return;
   }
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
      if ( !result.ambiguous )
      {
         group.catalogKind = candidate.kind;
         if ( group.target == "Untitled target" )
            this.targetCombo.setItemText( this.targetCombo.currentItem, wnShort( candidate.name, 42 ) + "  [" + wnCombination( group.channels ) + "]" );
      }
      var description = candidate.description || candidate.kind;
      this.catalogLabel.text = wnShort( (result.ambiguous ? "Ambiguous field · possible match " : "SIMBAD · ")
         + candidate.name + " (" + description + ")", 115 );
      this.catalogLabel.toolTip = this.catalogLabel.text + "\n" + fieldText;
   }
   this.renderWorkflow();
};
WorkflowNavigatorDialog.prototype.refreshRoutes = function( selected )
{
   this.restoringSelection = true;
   this.routes = this.group.placeholder ? [["auto", "Choose a custom workflow"]] : WN_ROUTES.slice();
   for ( var i = 0; i < this.customWorkflows.length; ++i )
   {
      var template = this.customWorkflows[i];
      this.routes.push( [template.id, "Custom · " + template.name] );
   }
   this.routeCombo.clear();
   for ( i = 0; i < this.routes.length; ++i )
      this.routeCombo.addItem( wnShort( this.routes[i][1], 65 ) );
   this.routeCombo.enabled = this.routes.length > 1;
   var index = this.routes.map( function( route ){ return route[0]; } ).indexOf( selected );
   this.routeCombo.currentItem = Math.max( 0, index );
   this.restoringSelection = false;
};

WorkflowNavigatorDialog.prototype.setRoute = function( route )
{
   wnWrite( "route/" + encodeURIComponent( this.group.key ), route );
   this.renderWorkflow();
};

WorkflowNavigatorDialog.prototype.selectedTemplate = function()
{
   var route = this.routes[this.routeCombo.currentItem];
   if ( route )
      for ( var i = 0; i < this.customWorkflows.length; ++i )
         if ( this.customWorkflows[i].id == route[0] ) return this.customWorkflows[i];
   return null;
};

WorkflowNavigatorDialog.prototype.saveCustomWorkflow = function( template )
{
   var replaced = false;
   for ( var i = 0; i < this.customWorkflows.length; ++i )
      if ( this.customWorkflows[i].id == template.id )
      {
         this.customWorkflows[i] = template;
         replaced = true;
         break;
      }
   if ( !replaced ) this.customWorkflows.push( template );
   wnWrite( "customWorkflows", JSON.stringify( this.customWorkflows ) );
   this.refreshRoutes( template.id );
   this.setRoute( template.id );
};

WorkflowNavigatorDialog.prototype.editCustomWorkflow = function( edit )
{
   var template = edit ? this.selectedTemplate() : null;
   if ( edit && !template ) return;
   var dialog = new WNWorkflowEditor( template );
   if ( dialog.execute() && dialog.savedTemplate )
   {
      dialog.savedTemplate.id = template ? template.id : wnCustomId( "custom-" );
      this.saveCustomWorkflow( dialog.savedTemplate );
   }
};

WorkflowNavigatorDialog.prototype.importCustomWorkflow = function()
{
   var dialog = new OpenFileDialog;
   dialog.caption = "Import Workflow Navigator JSON";
   dialog.filters = [["Workflow JSON", ".json"]];
   if ( !dialog.execute() ) return;
   try
   {
      var path = dialog.fileName;
      if ( new FileInfo( path ).size > 4*1024*1024 ) throw new Error( "Choose a workflow file smaller than 4 MB." );
      var template = wnValidateCustom( JSON.parse( File.readTextFile( path ).replace( /^\uFEFF/, "" ) ) );
      template.id = wnCustomId( "custom-" );
      this.saveCustomWorkflow( template );
   }
   catch ( e ) { new MessageBox( String( e.message || e ), "Import workflow" ).execute(); }
};

WorkflowNavigatorDialog.prototype.exportCustomWorkflow = function()
{
   var template = this.selectedTemplate();
   if ( !template ) return;
   var dialog = new SaveFileDialog;
   dialog.caption = "Export Workflow Navigator JSON";
   dialog.filters = [["Workflow JSON", ".json"]];
   dialog.initialPath = (template.name.replace( /[^a-z0-9_-]+/gi, "-" ) || "workflow") + ".json";
   dialog.overwritePrompt = true;
   if ( !dialog.execute() ) return;
   try
   {
      var path = dialog.fileName;
      if ( !/\.json$/i.test( path ) )
      {
         path += ".json";
         if ( File.exists( path ) ) throw new Error( "That JSON file already exists. Choose its full filename to replace it." );
      }
      File.writeTextFile( path, JSON.stringify( wnValidateCustom( template ), null, 2 ) + "\n" );
   }
   catch ( e ) { new MessageBox( String( e.message || e ), "Export workflow" ).execute(); }
};

WorkflowNavigatorDialog.prototype.renderWorkflow = function()
{
   if ( !this.group || this.restoringSelection ) return;
   var type = WN_TYPES[this.typeCombo.currentItem] || "Auto";
   var route = (this.routes[this.routeCombo.currentItem] || WN_ROUTES[0])[0];
   var template = this.selectedTemplate();
   this.customEdit.enabled = this.customExport.enabled = !!template;
   this.typeCombo.enabled = !this.group.placeholder && !template;
   if ( template )
   {
      this.workflow = { family:template.name, templateId:template.id,
         kind:type == "Auto" ? this.group.catalogKind || this.group.type : type,
         combo:wnCombination( this.group.channels ), steps:template.steps };
   }
   else if ( this.group.placeholder )
   {
      this.workflow = null;
      this.checklist.clear();
      this.updateChartRange();
      this.workflowLabel.text = "No workflow selected";
      this.targetInfo.text = "No source stacks";
      this.status.text = "Open stacked images, or create or import a custom workflow.";
      this.detailTitle.text = "Stage instructions";
      this.detail.text = "";
      return;
   }
   else
      this.workflow = wnBuildWorkflow( this.group, type, route );
   this.progressKey = wnProgressKey( this.group, this.workflow );
   this.progress = wnLoadProgress( this.progressKey );
   this.workflowLabel.text = (template ? "Custom · " : route == "auto" ? "" : "Manual · ") + this.workflow.family;
   this.buildingChecklist = true;
   this.checklist.clear();
   for ( var i = 0; i < this.workflow.steps.length; ++i )
   {
      var s = this.workflow.steps[i], n = new TreeBoxNode( this.checklist );
      n._wnIndex = i; n.checkable = true; n.checked = !!this.progress[s.id];
      n.setText( 0, (i + 1) + ". " + s.title );
   }
   this.buildingChecklist = false;
   this.updateChartRange();
   this.chart.verticalScrollPosition = 0;
   this.selectStep( 0 );
   this.updateCount();
};
WorkflowNavigatorDialog.prototype.saveProgress = function()
{
   wnWrite( this.progressKey, JSON.stringify( this.progress ) );
};
function wnChartLines( font, title, maxWidth )
{
   var lines = [], remaining = title;
   while ( remaining )
   {
      var length = remaining.length;
      while ( length > 1 && font.width( remaining.slice( 0, length ) ) > maxWidth ) --length;
      if ( length < remaining.length )
      {
         var space = remaining.lastIndexOf( " ", length );
         if ( space > 0 ) length = space;
      }
      lines.push( remaining.slice( 0, length ) );
      remaining = remaining.slice( length ).trim();
   }
   return lines;
}

WorkflowNavigatorDialog.prototype.updateChartRange = function()
{
   var v = this.chart.viewport, font = v.font, rows = this.workflow ? this.workflow.steps : [];
   var y = 11, boxes = [];
   for ( var i = 0; i < rows.length; ++i )
   {
      var x = rows[i].lane ? 40 : 14;
      var lines = wnChartLines( font, (i + 1) + ". " + rows[i].title, Math.max( 80, v.width - x - 55 ) );
      var width = 0;
      for ( var j = 0; j < lines.length; ++j ) width = Math.max( width, font.width( lines[j] ) );
      var h = lines.length*font.height + 12;
      boxes.push( { x:x, y:y, width:width + 39, height:h, lines:lines } );
      y += h + 14;
   }
   this.chartBoxes = boxes;
   this.chart.setVerticalScrollRange( 0, Math.max( 0, y - v.height ) );
   v.update();
};

WorkflowNavigatorDialog.prototype.updateCount = function()
{
   var done = 0, s = this.workflow.steps;
   for ( var i = 0; i < s.length; ++i ) if ( this.progress[s[i].id] ) ++done;
   var ch = wnChannelList( this.group.channels ).join( ", " );
   var count = this.group.files.length;
   this.targetInfo.text = (ch ? "Channels   " + ch + "   ·   " : "") + count + (count == 1 ? " source stack" : " source stacks");
   this.status.text = (this.group.placeholder ? "" : "Object   " + this.workflow.kind + "   ·   ") +
      done + "/" + s.length + " complete";
};
WorkflowNavigatorDialog.prototype.selectStep = function( index, reveal )
{
   if ( !this.workflow || index < 0 || index >= this.workflow.steps.length ) return;
   this.selected = index;
   var s = this.workflow.steps[index];
   this.detailTitle.text = (index + 1) + ". " + s.title;
   this.detail.text = s.detail;
   var node = this.checklist.child( index );
   if ( node )
   {
      this.checklist.currentNode = node;
   }
   var card = this.chartBoxes[index];
   if ( reveal && card )
   {
      var top = this.chart.verticalScrollPosition, height = this.chart.viewport.height;
      if ( card.y < top ) this.chart.verticalScrollPosition = Math.max( 0, card.y - 6 );
      else if ( card.y + card.height > top + height )
         this.chart.verticalScrollPosition = card.y + card.height - height + 6;
   }
   this.chart.viewport.update();
};
WorkflowNavigatorDialog.prototype.clickChart = function( x, y, button )
{
   if ( !this.workflow || button != 1 ) return false;
   var chartY = y + this.chart.verticalScrollPosition;
   for ( var i = 0; i < this.chartBoxes.length; ++i )
   {
      var card = this.chartBoxes[i];
      if ( x < card.x || x > card.x + card.width || chartY < card.y || chartY > card.y + card.height )
         continue;
      this.selectStep( i );
      if ( x < card.x + 24 )
      {
         var step = this.workflow.steps[i];
         this.progress[step.id] = !this.progress[step.id];
         this.checklist.child( i ).checked = !!this.progress[step.id];
         this.saveProgress();
         this.updateCount();
         this.chart.viewport.update();
      }
      return true;
   }
   return false;
};

WorkflowNavigatorDialog.prototype.paintChart = function()
{
   var v = this.chart.viewport, g = new Graphics( v );
   g.fillRect( 0, 0, v.width, v.height, new Brush( 0xFF17212B ) );
   if ( !this.workflow ) { g.end(); return; }
   var scroll = this.chart.verticalScrollPosition, font = v.font;
   g.font = font;
   for ( var i = 0; i < this.chartBoxes.length; ++i )
   {
      var card = this.chartBoxes[i], y = card.y - scroll;
      if ( y + card.height < 0 || y > v.height + 14 ) continue;
      var x = card.x, w = card.width;
      if ( i > 0 )
      {
         var previous = this.chartBoxes[i - 1], start = previous.x + 16, end = x + 16;
         g.pen = new Pen( 0xFF6F879A, 1 );
         g.drawLine( start, y-14, start, y-8 );
         g.drawLine( start, y-8, end, y-8 );
         g.drawLine( end, y-8, end, y );
         g.drawLine( end-3, y-4, end, y );
         g.drawLine( end+3, y-4, end, y );
      }
      var done = !!this.progress[this.workflow.steps[i].id], chosen = i == this.selected;
      g.fillRect( x, y, x+w, y+card.height, new Brush( chosen ? 0xFF2E5F80 : done ? 0xFF244B45 : 0xFF263746 ) );
      g.pen = new Pen( chosen ? 0xFF75C8F2 : done ? 0xFF78CC9A : 0xFF496479, 1 );
      g.drawRect( x, y, x+w, y+card.height );
      g.pen = new Pen( 0xFFE8F1F6 );
      var checkY = y + Math.round( (card.height - 10)/2 );
      g.drawRect( x+8, checkY, x+18, checkY+10 );
      if ( done )
      {
         g.drawLine( x+10, checkY+5, x+13, checkY+8 );
         g.drawLine( x+13, checkY+8, x+17, checkY+2 );
      }
      for ( var j = 0; j < card.lines.length; ++j )
         g.drawText( x+27, y+6+font.ascent+j*font.height, card.lines[j] );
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
