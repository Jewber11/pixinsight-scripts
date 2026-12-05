/* Workflow engine entry point for the native process interface. */
function wnModuleRecord()
{
   return Array.prototype.map.call( arguments, function( value )
   {
      return String( value ).replace( /%/g, "%25" ).replace( /\t/g, "%09" )
         .replace( /\n/g, "%0A" ).replace( /\r/g, "%0D" );
   } ).join( "\t" );
}

function wnModuleWorkflow( action, channelList, value, key, checked )
{
   var requested = channelList.split( "," );
   var channels = action == "detect" ? wnCollectChannels() :
      WN_CHANNELS.filter( function( channel ){ return requested.indexOf( channel ) >= 0; } );
   var routeKey = "route/" + encodeURIComponent( wnChannelKey( channels ) );
   var library = wnLoadCustomLibrary();
   var routes = wnRoutes( library );
   var route = action == "route" ? value : wnRead( routeKey );
   if ( !routes.some( function( item ){ return item[0] == route; } ) ) route = "auto";

   var template = wnFindTemplate( library, route ), updated = null;
   if ( action == "new" ) updated = wnEditTemplate( null );
   if ( action == "edit" && template ) updated = wnEditTemplate( template );
   if ( action == "import" ) updated = wnImportTemplate();
   if ( action == "export" ) wnExportTemplate( template );
   if ( updated )
   {
      wnSaveTemplate( library, updated );
      routes = wnRoutes( library );
      route = updated.id;
      template = updated;
   }
   if ( action == "route" || updated ) wnWrite( routeKey, route );

   var workflow = template ? { family:template.name, templateId:template.id, steps:template.steps } :
      (channels.length || route != "auto" ? wnBuildWorkflow( channels, route ) : null);
   var pin = workflow ? { key:wnProgressKey( channels, workflow ), stages:workflow.steps } : null;
   var rows = [wnModuleRecord( "WN1", channels.join( "," ), route, pin ? pin.key : "", workflow ? workflow.family : "" )];
   for ( var i = 0; i < routes.length; ++i )
      rows.push( wnModuleRecord( "route", routes[i][0], routes[i][1] ) );
   if ( pin )
   {
      var progress = wnLoadProgress( pin.key );
      if ( action == "check" )
      {
         if ( key != pin.key || !pin.stages.some( function( stage ){ return stage.id == value; } ) )
            throw new Error( "The workflow changed. Refresh the checklist and try again." );
         progress[value] = checked;
         wnWrite( pin.key, JSON.stringify( progress ) );
      }
      wnSyncProgress( pin, progress );
      for ( i = 0; i < pin.stages.length; ++i )
      {
         var stage = pin.stages[i];
         rows.push( wnModuleRecord( "step", stage.id, stage.title, stage.detail || "",
            wnStepChecked( progress, stage.id ) ? "1" : "0" ) );
      }
   }
   return rows.join( "\n" );
}

function wnModuleDispatch()
{
   function parameter( name )
   {
      return Parameters.has( name ) ? Parameters.getString( name ) : "";
   }
   var path = parameter( "wnModuleOutput" );
   if ( !/^WorkflowNavigator-[A-Z0-9]{24}(?:_[0-9]+)?$/.test( File.extractName( path ) ) || !File.exists( path ) )
      throw new Error( "Workflow Navigator needs a temporary response file." );
   var response;
   try
   {
      response = wnModuleWorkflow( parameter( "wnModuleAction" ), parameter( "channels" ),
         parameter( "value" ), parameter( "key" ), parameter( "checked" ) == "1" );
   }
   catch ( e )
   {
      response = wnModuleRecord( "error", e.message || e );
   }
   File.writeTextFile( path, response );
}
