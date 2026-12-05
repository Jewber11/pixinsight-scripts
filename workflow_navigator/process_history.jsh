/* Match completed image operations to stages with recognizable process IDs. */
var WN_HISTORY_RULES = [
   { tools:["MultiscaleGradientCorrection"], stages:["galaxy-6", "dust-5"], color:true },
   { tools:["GradientCorrection"], stages:["dust-7"], color:true },
   { tools:["DynamicBackgroundExtraction", "DBE"], stages:["dust-7"], color:true },
   { tools:["AutomaticBackgroundExtractor", "ABE"], stages:["dust-7"], color:true },
   { tools:["GraXpert"], stages:["dust-7"], color:true },
   { tools:["SpectrophotometricColorCalibration", "SPCC"], stages:["galaxy-9", "dust-9"], color:true },
   { tools:["StarXTerminator", "SXT"],
     stages:["galaxy-12", "dust-11", "sho-7", "hoo-7", "color-7"], color:true },
   { tools:["StarNet2", "StarNet"],
     stages:["galaxy-12", "dust-11", "sho-7", "hoo-7", "color-7"], color:true },
   { tools:["NoiseXTerminator", "NXT"],
     stages:["galaxy-13", "dust-12", "sho-8", "hoo-8", "color-8"], color:true },
   { tools:["GeneralizedHyperbolicStretch", "GHS"],
     stages:["galaxy-15", "dust-14", "sho-9", "hoo-10", "color-9"], color:true },
   { tools:["HDRMultiscaleTransform", "HDRMT"], stages:["galaxy-21", "dust-23", "sho-15", "hoo-20"] },
   { tools:["LocalHistogramEqualization", "LHE"], stages:["galaxy-22", "dust-21", "sho-16", "hoo-18", "color-12"] }
];
var WN_CUSTOM_HISTORY_TOOLS = [
   "DynamicCrop", "ImageSolver", "ImageIntegration", "DrizzleIntegration", "SpectrophotometricFluxCalibration",
   "BlurXTerminator", "ChannelCombination", "ChannelExtraction", "RangeSelection", "CurvesTransformation",
   "HistogramTransformation", "ArcsinhStretch", "StatisticalStretch", "MaskedStretch"
];

function wnHistoryTarget( pin, window )
{
   var path = window.filePath || "";
   var name = path ? wnBase( path ) : window.mainView.id;
   var key = pin.key.split( "/" )[1];
   if ( !key || key == "workspace%2Fcustom" || wnReadPin( window ) ) return false;
   var target = wnImageTarget( window, name );
   var legacyKey = wnLegacyGroupKey( name, path );
   return key == encodeURIComponent( wnGroupKey( target, path ) ) ||
      (target || legacyKey.indexOf( "untitledtarget/" ) == 0) && key == encodeURIComponent( legacyKey );
}

function wnExecutedProcesses( pin )
{
   var executed = { all:Object.create( null ), color:Object.create( null ) };
   var windows = ImageWindow.windows;
   for ( var i = 0; i < windows.length; ++i )
   {
      var window = windows[i];
      if ( !window || window.isNull || window.mainView.isNull || !wnHistoryTarget( pin, window ) ) continue;
      var view = window.mainView;
      // Older PJSR builds expose the history index without the process instances.
      ["initialProcessing", "processing"].forEach( function( property )
      {
         if ( !(property in view) ) return;
         try
         {
            var history = view[property];
            for ( var j = 0; history && j < history.length; ++j )
            {
               var id = wnCanonical( history[j].processId() );
               executed.all[id] = true;
               if ( view.image.isColor ) executed.color[id] = true;
            }
         }
         catch ( e ) {} // History may be unavailable for an individual view.
      } );
   }
   return executed;
}

function wnHistoryWords( text )
{
   return " " + text.replace( /([a-z0-9])([A-Z])/g, "$1 $2" ).replace( /([A-Z])([A-Z][a-z])/g, "$1 $2" )
      .toLowerCase().replace( /[^a-z0-9]+/g, " " ).trim() + " ";
}

function wnApplyHistory( pin, progress, executed )
{
   var changed = false;
   var custom = /\/custom-[a-z0-9-]+$/.test( pin.key );
   var rules = custom ? WN_HISTORY_RULES.concat( WN_CUSTOM_HISTORY_TOOLS.map( function( tool )
   {
      return { tools:[tool] };
   } ) ) : WN_HISTORY_RULES;
   for ( var i = 0; i < rules.length; ++i )
   {
      var rule = rules[i];
      var found = custom || !("color" in rule) ? executed.all : executed.color;
      if ( !rule.tools.some( function( tool ){ return wnHasProgress( found, wnCanonical( tool ) ); } ) )
         continue;
      var matches = pin.stages.filter( function( step )
      {
         if ( !custom ) return rule.stages.indexOf( step.id ) >= 0;
         var title = wnHistoryWords( step.title );
         return rule.tools.some( function( tool ){ return title.indexOf( wnHistoryWords( tool ) ) >= 0; } );
      } );
      // A tool used in multiple custom stages does not identify which stage ran.
      if ( matches.length == 1 && !wnHasProgress( progress, matches[0].id ) )
      {
         progress[matches[0].id] = true;
         changed = true;
      }
   }
   return changed;
}

function wnSyncProgress( pin, progress )
{
   if ( !wnApplyHistory( pin, progress, wnExecutedProcesses( pin ) ) ) return false;
   wnWrite( pin.key, JSON.stringify( progress ) );
   return true;
}
