#include <pjsr/Sizer.jsh>
#include <pjsr/DataType.jsh>
#include <pjsr/UndoFlag.jsh>
#include "guide_data.jsh"
#include "custom_workflows.jsh"
#include "workspace_checklist.jsh"
#include "process_history.jsh"

#feature-id    Sam's Scripts > Workflow Navigator
#feature-info  Compact processing checklists with workspace channel detection, manual workflow selection, and native workspace pins.

/* Workflow Navigator: guidance and tracking only; it never processes images. */
var WN_KEY = "WorkflowNavigator/v1/";
var WN_EXT = /\.(xisf|fits?|fts|tiff?)$/i;
var WN_AUXILIARY = /(^|[_ .-])(?:mask|preview|rejection|weights?|stars)(?=$|[_ .-])/i;
var WN_CALIBRATION_MASTER = /(?:^|[_ .-])master[_. -]?(?:bias|dark|flat)(?=$|[_ .-])/i;
var WN_CHANNELS = ["L", "R", "G", "B", "Ha", "OIII", "SII", "RGB", "OSC", "Dual"];
var WN_FILTER_ALIASES = {
   L:"L", LUM:"L", LUMINANCE:"L", LUMA:"L",
   R:"R", RED:"R", G:"G", GREEN:"G", B:"B", BLUE:"B",
   HA:"Ha", HALPHA:"Ha", OIII:"OIII", O3:"OIII", OXYGEN:"OIII", OXYGENIII:"OIII",
   SII:"SII", S2:"SII", SULFUR:"SII", SULPHUR:"SII", SULFURII:"SII", SULPHURII:"SII",
   RGB:"RGB", OSC:"OSC", COLOR:"OSC", COLOUR:"OSC",
   ONESHOTCOLOR:"OSC", ONECOLOR:"OSC",
   DUALBAND:"Dual", DUONARROWBAND:"Dual", DUO:"Dual", DB:"Dual", LEXTREME:"Dual", LENHANCE:"Dual"
};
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
function wnCanonical( s ) { return s.toLowerCase().replace( /[^a-z0-9]/g, "" ); }
function wnChannelMap( channels )
{
   var map = {};
   for ( var i = 0; i < WN_CHANNELS.length; ++i )
      map[WN_CHANNELS[i]] = channels.indexOf( WN_CHANNELS[i] ) >= 0;
   return map;
}
function wnChannelList( map )
{
   return WN_CHANNELS.filter( function( channel ){ return map[channel]; } );
}
function wnHasColor( c ) { return c.RGB || c.OSC || c.R && c.G && c.B; }

function wnExtractChannels( name )
{
   var normalized = String( name ).toUpperCase()
      .replace( /H[ _-]*[\u03B1\u0391]/g, "HA" )
      .replace( /(^|[^A-Z0-9])H[ _-]+ALPHA(?=$|[^A-Z])/g, "$1HALPHA" )
      .replace( /(^|[^A-Z0-9])O[ _\[\]-]+(III|3)(?=$|[^A-Z])/g, "$1O$2" )
      .replace( /(^|[^A-Z0-9])S[ _\[\]-]+(II|2)(?=$|[^A-Z])/g, "$1S$2" )
      .replace( /(^|[^A-Z0-9])L[ _-]+(EXTREME|ENHANCE)(?=$|[^A-Z])/g, "$1L$2" )
      .replace( /(^|[^A-Z0-9])DUAL[ _-]+BAND(?=$|[^A-Z])/g, "$1DUALBAND" );
   var tokens = normalized.split( /[^A-Z0-9]+/ ), found = wnChannelMap( [] );
   for ( var i = 0; i < tokens.length; ++i )
   {
      var token = tokens[i];
      var alias = token.replace( /^(HALPHA|HA)656(?:NM)?$/, "$1" )
         .replace( /^(OIII)(?:500|501)(?:NM)?$/, "$1" )
         .replace( /^(SII)(?:672|673)(?:NM)?$/, "$1" );
      if ( Object.prototype.hasOwnProperty.call( WN_FILTER_ALIASES, alias ) )
         found[WN_FILTER_ALIASES[alias]] = true;
      if ( token == "LRGB" ) { found.L = true; found.RGB = true; }
      if ( /^(SHO|HOS|HSO|HOO)$/.test( token ) )
      {
         found.Ha = found.OIII = true;
         if ( token != "HOO" ) found.SII = true;
      }
      if ( /^(HA|HALPHA)(OIII|O3)?(LRGB|RGB)$/.test( token ) )
      {
         found.Ha = found.RGB = true;
         if ( /OIII|O3/.test( token ) ) found.OIII = true;
         if ( /LRGB$/.test( token ) ) found.L = true;
      }
      if ( /^(OSC|RGB)(DUALBAND|DUO|DB)$/.test( token ) ) found.OSC = found.Dual = true;
   }
   return wnChannelList( found );
}

function wnFilterChannels( window )
{
   var keywords = window.keywords;
   for ( var i = 0; keywords && i < keywords.length; ++i )
      if ( keywords[i].name.trim().toUpperCase() == "FILTER" )
      {
         var channels = wnExtractChannels( keywords[i].value );
         if ( channels.length ) return channels;
      }
   var filter = window.mainView.propertyValue( "Instrument:Filter:Name" );
   return filter ? wnExtractChannels( filter ) : [];
}

function wnImageChannels( window )
{
   var view = window.mainView, name = view.id, file = wnBase( window.filePath || "" );
   if ( WN_AUXILIARY.test( name ) || WN_AUXILIARY.test( file ) ||
        WN_CALIBRATION_MASTER.test( name ) || WN_CALIBRATION_MASTER.test( file ) ) return [];
   var fromView = wnExtractChannels( name ), fromFile = wnExtractChannels( file );
   var filter = wnFilterChannels( window );
   if ( filter.length == 1 && filter[0] == "Dual" ) return filter;
   // A combined color image can retain the FILTER tag of one source master.
   if ( view.image.isColor )
   {
      if ( wnHasColor( wnChannelMap( fromView ) ) ) return fromView;
      if ( wnHasColor( wnChannelMap( fromFile ) ) ) return fromFile;
   }
   if ( filter.length ) return filter;
   if ( fromView.length ) return fromView;
   if ( fromFile.length ) return fromFile;
   return view.image.isColor ? ["OSC"] : [];
}

function wnWorkspaceImages()
{
   var windows = typeof ImageWindow.openWindows != "undefined" ? ImageWindow.openWindows : ImageWindow.windows;
   return windows.filter( function( window )
   {
      return window && !window.isNull && !window.mainView.isNull && !wnReadPin( window );
   } );
}

function wnCollectChannels()
{
   var found = wnChannelMap( [] );
   var windows = wnWorkspaceImages();
   for ( var i = 0; i < windows.length; ++i )
   {
      var channels = wnImageChannels( windows[i] );
      for ( var j = 0; j < channels.length; ++j )
         found[channels[j]] = true;
   }
   return wnChannelList( found );
}

function wnChannelKey( channels )
{
   return "channels/" + (channels.join( "+" ) || "none");
}
function wnCombination( c )
{
   var color = wnHasColor( c );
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
      return c.OSC ? "OSC" : "RGB";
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
   for ( var i = 0; i < source.length; ++i )
      if ( !wnIsStackInspection( source[i] ) )
         rows.push( wnStep( source[i].id, source[i].title, source[i].detail ) );
   return rows;
}
function wnIsStackInspection( step )
{
   return /^(color-1|incomplete-1|(galaxy|dust|sho|hoo)-2)$/.test( step.id );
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
      rows[8].detail += " Protect the galaxy nucleus and build a separate outer-halo mask.";
      rows[9].detail += " Blend deep outer arms and halo back into the base image without changing the core.";
   }
   if ( kind == "Dust" )
   {
      rows[2].detail += " For IFN or reflection fields, use very conservative MGC scales and reject any model containing dust.";
      rows[6].detail += " Keep low-frequency denoising particularly weak so cirrus is retained.";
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
function wnBuildWorkflow( channels, route )
{
   var c = wnChannelMap( channels ), color = wnHasColor( c ), rows, family, missing = "";
   var combo = wnCombination( c );
   if ( !route || route == "auto" )
      route = c.Ha && c.OIII && c.SII ? "sho" : color ? "broadband" :
         c.Dual || c.Ha && c.OIII ? "hoo" : "";
   if ( c.Dual ) c.Ha = c.OIII = true;
   if ( route == "galaxy" )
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
   else if ( route == "dust" )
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
   else if ( route == "sho" )
   {
      rows = wnGuide( "sho" ); family = "SHO Emission Nebula";
      if ( !(c.SII && c.Ha && c.OIII) ) missing = "Check that SII, H-alpha and OIII are available before building SHO. Extract H-alpha and OIII first if using dual-band data.";
      if ( c.Dual && (channels.indexOf( "Ha" ) < 0 || channels.indexOf( "OIII" ) < 0) ) rows.unshift( wnDualExtraction() );
      if ( !(c.R && c.G && c.B) && !c.RGB && !c.OSC ) rows = wnDrop( rows, ["sho-22"] );
      else rows = wnDrop( rows, ["sho-23"] );
   }
   else if ( route == "hoo" )
   {
      rows = wnGuide( "hoo" ); family = "HOO / Supernova Remnant";
      if ( !(c.Ha && c.OIII) ) missing = "Provide H-alpha and OIII masters or a dual-band stack before building HOO.";
      if ( c.Dual && (channels.indexOf( "Ha" ) < 0 || channels.indexOf( "OIII" ) < 0) ) rows.unshift( wnDualExtraction() );
      if ( !(c.R && c.G && c.B) && !c.RGB && !c.OSC ) rows = wnDrop( rows, ["hoo-23"] );
      if ( !c.SII ) rows = wnDrop( rows, ["hoo-22"] );
   }
   else if ( route == "broadband" )
   {
      rows = wnColorSteps( "", c );
      family = c.L && color ? "LRGB" : "Broadband / OSC";
      rows = wnAddBroadbandBranches( rows, c, "color" );
      if ( !color ) missing = "Provide a broadband RGB or OSC stack, or R, G and B masters.";
   }
   else
   {
      rows = [wnStep( "incomplete-2", "Choose a processing route", "For SHO, open SII, H-alpha and OIII. For HOO, open H-alpha and OIII or a dual-band stack. For broadband, open R, G and B, RGB, or OSC. You can also choose a workflow directly." )];
      family = "Incomplete channel set";
   }
   if ( missing ) rows.unshift( wnStep( "confirm-inputs", "Confirm workflow inputs", missing ) );
   if ( family != "Incomplete channel set" )
      rows.push( wnStep( "finish-export", "Save and export", "Save the final full-resolution XISF with processing history. Export a presentation TIFF or JPEG copy after final quality control; keep the linear masters and working branches." ) );
   // Optional stages from the guides remain visible; the user decides whether to use them.
   for ( var i = 0; i < rows.length; ++i )
      if ( /optional|star|halo|deep|mask|blend|luminance|sii|oiii/i.test( rows[i].title ) ) rows[i].lane = 1;
   return { family:family, combo:combo, steps:rows };
}
function wnDualExtraction()
{
   return wnStep( "dual-extract", "Extract H-alpha and OIII", "Extract separate H-alpha and OIII channels from the dual-band OSC integration. Inspect cross-talk and halos, then align the extracted linear channels." );
}
function wnProgressKey( channels, workflow )
{
   return "progress/" + encodeURIComponent( wnChannelKey( channels ) ) + "/" +
      (workflow.templateId || wnCanonical( workflow.family ));
}
function wnLoadProgress( key, previousKeys )
{
   var progress = Object.create( null );
   var keys = [key].concat( previousKeys || [] );
   for ( var i = 0; i < keys.length; ++i )
   {
      try
      {
         var saved = JSON.parse( wnRead( keys[i] ) || "null" );
         if ( !saved || typeof saved != "object" || Array.isArray( saved ) ) continue;
         Object.keys( saved ).forEach( function( id )
         {
            if ( !wnHasProgress( progress, id ) && typeof saved[id] == "boolean" )
               progress[id] = saved[id];
         } );
         if ( i === 0 ) break;
      }
      catch ( e ) {}
   }
   return progress;
}
function wnHasProgress( progress, id ) { return Object.prototype.hasOwnProperty.call( progress, id ); }
function wnStepChecked( progress, id ) { return wnHasProgress( progress, id ) && progress[id] === true; }
function wnShort( s, max ) { return s.length > max ? s.substr( 0, max - 1 ) + "..." : s; }

function WorkflowNavigatorDialog()
{
   this.__base__ = Dialog;
   this.__base__();
   this.windowTitle = "Workflow Checklist";
   this.channels = wnCollectChannels();
   this.customWorkflows = wnLoadCustomLibrary();
   this.workflow = null;
   this.progress = {};
   this.pinOnExit = null;
   this.refreshPinOnExit = null;
   this.status = new Label( this );
   this.channelsLabel = new Label( this );
   this.channelsLabel.text = this.channels.join( "  " ) || "No channels detected";
   this.optionsPanel = new Control( this );
   this.routeCombo = new ComboBox( this );
   this.routeCombo.toolTip = "Select Auto to choose a workflow from the detected channels.";
   this.routeCombo.onItemSelected = function( index )
   {
      var dialog = this.dialog;
      if ( dialog.restoringSelection || index < 0 || index >= dialog.routes.length ) return;
      dialog.setRoute( dialog.routes[index][0] );
   };
   this.workflowLabel = new Label( this );
   var customNew = new PushButton( this.optionsPanel ); customNew.text = "New custom";
   customNew.onClick = function(){ this.dialog.editCustomWorkflow( false ); };
   this.customEdit = new PushButton( this.optionsPanel ); this.customEdit.text = "Edit custom";
   this.customEdit.onClick = function(){ this.dialog.editCustomWorkflow( true ); };
   var customImport = new PushButton( this.optionsPanel ); customImport.text = "Import JSON";
   customImport.onClick = function(){ this.dialog.importCustomWorkflow(); };
   this.customExport = new PushButton( this.optionsPanel ); this.customExport.text = "Export JSON";
   this.customExport.onClick = function(){ this.dialog.exportCustomWorkflow(); };
   var customRow = new HorizontalSizer;
   customRow.spacing = 6;
   customRow.addStretch();
   customRow.add( customNew );
   customRow.add( this.customEdit );
   customRow.add( customImport );
   customRow.add( this.customExport );
   var workflowRow = new HorizontalSizer; workflowRow.spacing = 7;
   var routeLabel = new Label( this ); routeLabel.text = "Workflow:";
   workflowRow.add( routeLabel ); workflowRow.add( this.routeCombo, 100 );
   workflowRow.add( this.channelsLabel );

   this.optionsPanel.sizer = customRow;
   var owner = this;

   this.checklist = new TreeBox( this );
   this.checklist.setMinSize( 360, 250 );
   this.checklist.numberOfColumns = 1;
   this.checklist.headerVisible = false;
   this.checklist.onNodeClicked = function( node )
   {
      if ( !node ) return;
      this.dialog.selectStep( node._wnIndex );
   };
   this.checklist.onNodeUpdated = function( node )
   {
      if ( !node || !this.dialog.workflow || this.dialog.buildingChecklist ) return;
      var step = this.dialog.workflow.steps[node._wnIndex];
      if ( !step ) return;
      this.dialog.progress[step.id] = node.checked;
      this.dialog.saveProgress(); this.dialog.updateCount();
   };
   this.checklist.onCurrentNodeUpdated = this.checklist.onNodeClicked;

   this.detail = new TextBox( this ); this.detail.readOnly = true;
   this.detail.setMinHeight( 112 );
   this.detail.hide();
   var instructions = new CheckBox( this ); instructions.text = "Instructions";
   instructions.onCheck = function( checked ){ owner.detail.visible = checked; };
   var setup = new CheckBox( this ); setup.text = "Setup";
   setup.onCheck = function( checked ){ owner.optionsPanel.visible = checked; };
   this.optionsPanel.hide();
   var close = new PushButton( this ); close.text = "Close";
   close.onClick = function(){ this.dialog.ok(); };
   this.checklistIcon = new ToolButton( this );
   this.checklistIcon.icon = this.scaledResource( ":/process-interface/new-instance.png" );
   this.checklistIcon.setScaledFixedSize( 24, 24 );
   this.checklistIcon.toolTip = "Drag to the PixInsight workspace to create a checklist process icon.";
   this.checklistIcon.onMousePress = function( x, y, button )
   {
      if ( button == 1 ) this.dialog.createChecklistIcon();
   };
   this.pinChecklist = new PushButton( this );
   this.pinChecklist.text = "Pin to workspace";
   this.pinChecklist.toolTip = "Show a native checklist view and close this editor.";
   this.pinChecklist.onClick = function(){ this.dialog.pinWorkspaceChecklist(); };
   this.pinView = new WNPinViewControls( this );
   var foot = new HorizontalSizer;
   foot.spacing = 6;
   foot.add( this.checklistIcon );
   foot.add( setup );
   foot.add( instructions );
   foot.addStretch();
   foot.add( this.pinChecklist );
   foot.add( close );
   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 6;
   this.sizer.add( workflowRow );
   this.sizer.add( this.optionsPanel );
   this.sizer.add( this.workflowLabel );
   this.sizer.add( this.status );
   this.sizer.add( this.checklist, 100 );
   this.sizer.add( this.detail );
   this.sizer.add( this.pinView.sizer );
   this.sizer.add( foot );
   this.resize( 485, 445 );
   this.routeKey = "route/" + encodeURIComponent( wnChannelKey( this.channels ) );
   var route = wnRead( this.routeKey );
   this.refreshRoutes( route );
   this.setRoute( this.routes[this.routeCombo.currentItem][0] );
}
WorkflowNavigatorDialog.prototype = new Dialog;

WorkflowNavigatorDialog.prototype.refreshRoutes = function( selected )
{
   this.restoringSelection = true;
   this.routes = WN_ROUTES.slice();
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
   wnWrite( this.routeKey, route );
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
   if ( this.restoringSelection ) return;
   var route = this.routes[this.routeCombo.currentItem][0];
   var template = this.selectedTemplate();
   this.customEdit.enabled = this.customExport.enabled = !!template;
   if ( !this.channels.length && route == "auto" )
   {
      this.workflow = null;
      this.checklist.clear();
      this.setWorkspaceChecklistEnabled( false );
      this.workflowLabel.text = "";
      this.status.text = "Open images or choose a workflow.";
      this.detail.text = "";
      return;
   }
   this.workflow = template ? { family:template.name, templateId:template.id, steps:template.steps } :
      wnBuildWorkflow( this.channels, route );
   this.setWorkspaceChecklistEnabled( true );
   var pin = wnChecklistPayload( this.channels, this.workflow );
   this.pinView.set( pin.view );
   this.progressKey = pin.key;
   this.progress = wnLoadProgress( this.progressKey );
   wnSyncProgress( pin, this.progress );
   wnShowPin( pin, this.progress, false );
   this.workflowLabel.text = this.workflow.family;
   this.buildingChecklist = true;
   this.checklist.clear();
   for ( var i = 0; i < this.workflow.steps.length; ++i )
   {
      var s = this.workflow.steps[i], n = new TreeBoxNode( this.checklist );
      n._wnIndex = i; n.checkable = true; n.checked = wnStepChecked( this.progress, s.id );
      n.setText( 0, (i + 1) + ". " + s.title );
   }
   this.buildingChecklist = false;
   this.selectStep( 0 );
   this.updateCount();
};
WorkflowNavigatorDialog.prototype.setWorkspaceChecklistEnabled = function( enabled )
{
   this.checklistIcon.enabled = enabled;
   this.pinChecklist.enabled = enabled;
   this.pinView.mode.enabled = enabled;
   if ( !enabled ) this.pinView.count.enabled = false;
};

WorkflowNavigatorDialog.prototype.createChecklistIcon = function()
{
   if ( !this.workflow ) return;
   var pin = wnChecklistPayload( this.channels, this.workflow );
   wnStorePin( pin );
   Parameters.set( "wnPinnedKey", pin.key );
   this.newInstance();
};

WorkflowNavigatorDialog.prototype.pinWorkspaceChecklist = function()
{
   if ( !this.workflow ) return;
   try
   {
      var pin = wnChecklistPayload( this.channels, this.workflow );
      pin.view = this.pinView.get();
      wnStorePin( pin );
      this.pinOnExit = pin;
      this.ok();
   }
   catch ( e ) { new MessageBox( String( e.message || e ), "Workspace checklist" ).execute(); }
};

WorkflowNavigatorDialog.prototype.saveProgress = function()
{
   wnWrite( this.progressKey, JSON.stringify( this.progress ) );
   if ( wnPinWindow( this.progressKey ) )
      this.refreshPinOnExit = wnChecklistPayload( this.channels, this.workflow );
};

WorkflowNavigatorDialog.prototype.updateCount = function()
{
   var done = 0, s = this.workflow.steps;
   for ( var i = 0; i < s.length; ++i ) if ( wnStepChecked( this.progress, s[i].id ) ) ++done;
   this.status.text = done + "/" + s.length + " complete";
};
WorkflowNavigatorDialog.prototype.selectStep = function( index )
{
   if ( !this.workflow || index < 0 || index >= this.workflow.steps.length ) return;
   this.detail.text = this.workflow.steps[index].detail || "";
};

function main()
{
   try
   {
      var key = Parameters.has( "wnPinnedKey" ) ? Parameters.getString( "wnPinnedKey" ) : "";
      if ( key )
      {
         var pin = wnLoadPinned( key );
         if ( !pin ) throw new Error( "Open Workflow Navigator and pin the checklist again." );
         wnEditPin( pin );
         return;
      }
      var active = wnReadPin( ImageWindow.activeWindow );
      if ( active )
      {
         wnEditPin( wnLoadPinned( active.key ) || active );
         return;
      }

      var dialog = new WorkflowNavigatorDialog;
      dialog.execute();
      if ( dialog.pinOnExit )
         wnShowPin( dialog.pinOnExit, wnLoadProgress( dialog.pinOnExit.key ), true );
      else if ( dialog.refreshPinOnExit )
         wnShowPin( dialog.refreshPinOnExit, wnLoadProgress( dialog.refreshPinOnExit.key ), false );
   }
   catch ( e ) { new MessageBox( String( e.message || e ), "Workflow Checklist" ).execute(); }
}
main();
