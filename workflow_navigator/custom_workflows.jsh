/* Local text templates for custom checklists. */
var WN_CUSTOM_FORMAT = "WorkflowNavigator";
var WN_STEP_LIMIT = 200;

function wnCustomId( prefix )
{
   return prefix + Date.now().toString( 36 ) + "-" + Math.random().toString( 36 ).slice( 2 );
}

function wnValidateCustom( document )
{
   if ( !document || document.format != WN_CUSTOM_FORMAT || document.version !== 1 )
      throw new Error( "Choose a Workflow Navigator JSON file (version 1)." );
   var name = typeof document.name == "string" ? document.name.trim() : "";
   if ( !name || name.length > 80 || /[\r\n]/.test( name ) )
      throw new Error( "Enter a workflow name of 1–80 characters." );
   if ( !Array.isArray( document.steps ) || !document.steps.length || document.steps.length > WN_STEP_LIMIT )
      throw new Error( "A workflow needs 1–" + WN_STEP_LIMIT + " stages." );

   var seen = Object.create( null ), steps = [];
   for ( var i = 0; i < document.steps.length; ++i )
   {
      var step = document.steps[i];
      if ( !step || typeof step.title != "string" || !step.title.trim() ||
           step.title.length > 120 || /[\r\n]/.test( step.title ) ||
           typeof step.detail != "string" || step.detail.length > 4000 )
         throw new Error( "Stage " + (i + 1) + " needs a title of up to 120 characters and instructions of up to 4,000 characters." );
      var id = typeof step.id == "string" && /^step-[a-z0-9-]{1,64}$/.test( step.id ) && !seen[step.id]
         ? step.id : wnCustomId( "step-" );
      seen[id] = true;
      steps.push( wnStep( id, step.title.trim(), step.detail, step.lane === 1 ? 1 : 0 ) );
   }
   return { format:WN_CUSTOM_FORMAT, version:1, name:name, steps:steps };
}

function wnLoadCustomLibrary()
{
   var library = [];
   try
   {
      var records = JSON.parse( wnRead( "customWorkflows" ) || "[]" );
      if ( !Array.isArray( records ) ) return library;
      for ( var i = 0; i < records.length; ++i )
      {
         try
         {
            var template = wnValidateCustom( records[i] );
            if ( typeof records[i].id != "string" || !/^custom-[a-z0-9-]{1,64}$/.test( records[i].id ) ) continue;
            template.id = records[i].id;
            library.push( template );
         }
         catch ( e ) { console.warningln( "Workflow Navigator custom workflow: " + e ); }
      }
   }
   catch ( e ) { console.warningln( "Workflow Navigator custom library: " + e ); }
   return library;
}

function wnCreateWorkflowEditor( template )
{
   var owner = new Dialog;
   owner.captureStage = wnCaptureCustomStage;
   owner.selectStage = wnSelectCustomStage;
   owner.rebuild = wnRebuildCustomStages;
   owner.addStage = wnAddCustomStage;
   owner.removeStage = wnRemoveCustomStage;
   owner.moveStage = wnMoveCustomStage;
   owner.windowTitle = template ? "Edit custom workflow" : "New custom workflow";
   owner.steps = template ? wnValidateCustom( template ).steps : [];
   owner.index = -1;

   owner.nameEdit = new Edit( owner );
   owner.nameEdit.text = template ? template.name : "";
   var nameLabel = new Label( owner );
   nameLabel.text = "Workflow name";
   var nameRow = new HorizontalSizer;
   nameRow.spacing = 6;
   nameRow.add( nameLabel );
   nameRow.add( owner.nameEdit, 100 );

   owner.stageList = new TreeBox( owner );
   owner.stageList.numberOfColumns = 1;
   owner.stageList.headerVisible = true;
   owner.stageList.setHeaderText( 0, "Stages" );
   owner.stageList.setMinSize( 260, 290 );
   owner.stageList.onCurrentNodeUpdated = function( node )
   {
      if ( node && !owner.rebuilding ) owner.selectStage( node._wnIndex );
   };

   owner.titleEdit = new Edit( owner );
   owner.detailEdit = new TextBox( owner );
   owner.detailEdit.setMinSize( 400, 160 );
   var titleLabel = new Label( owner );
   titleLabel.text = "Stage title";
   var detailLabel = new Label( owner );
   detailLabel.text = "Instructions";
   var editor = new VerticalSizer;
   editor.spacing = 6;
   editor.add( titleLabel );
   editor.add( owner.titleEdit );
   editor.add( detailLabel );
   editor.add( owner.detailEdit, 100 );

   function button( label, handler )
   {
      var control = new PushButton( owner );
      control.text = label;
      control.onClick = handler;
      return control;
   }
   var tools = new HorizontalSizer;
   tools.spacing = 6;
   tools.add( button( "Add stage", function(){ owner.addStage(); } ) );
   tools.add( button( "Remove", function(){ owner.removeStage(); } ) );
   tools.add( button( "Move up", function(){ owner.moveStage( -1 ); } ) );
   tools.add( button( "Move down", function(){ owner.moveStage( 1 ); } ) );
   tools.addStretch();

   var body = new HorizontalSizer;
   body.spacing = 10;
   body.add( owner.stageList, 40 );
   body.add( editor, 60 );
   var footer = new HorizontalSizer;
   footer.spacing = 6;
   footer.addStretch();
   footer.add( button( "Save workflow", function()
   {
      try
      {
         owner.captureStage();
         owner.savedTemplate = wnValidateCustom( { format:WN_CUSTOM_FORMAT, version:1, name:owner.nameEdit.text, steps:owner.steps } );
         owner.ok();
      }
      catch ( e ) { new MessageBox( String( e.message || e ), "Custom workflow" ).execute(); }
   } ) );
   footer.add( button( "Cancel", function(){ owner.cancel(); } ) );

   owner.sizer = new VerticalSizer;
   owner.sizer.margin = 10;
   owner.sizer.spacing = 8;
   owner.sizer.add( nameRow );
   owner.sizer.add( body, 100 );
   owner.sizer.add( tools );
   owner.sizer.add( footer );
   if ( owner.steps.length ) owner.rebuild( 0 );
   else owner.addStage();
   owner.resize( 730, 430 );
   return owner;
}

function wnCaptureCustomStage()
{
   if ( this.index < 0 ) return;
   var step = this.steps[this.index];
   step.title = this.titleEdit.text;
   step.detail = this.detailEdit.text;
   var node = this.stageList.child( this.index );
   if ( node ) node.setText( 0, (this.index + 1) + ". " + (step.title.trim() || "Untitled stage") );
}

function wnSelectCustomStage( index )
{
   if ( this.index == index ) return;
   this.captureStage();
   this.index = index;
   var step = this.steps[index];
   this.titleEdit.text = step ? step.title : "";
   this.detailEdit.text = step ? step.detail : "";
   this.titleEdit.enabled = this.detailEdit.enabled = !!step;
}

function wnRebuildCustomStages( index )
{
   this.rebuilding = true;
   this.stageList.clear();
   for ( var i = 0; i < this.steps.length; ++i )
   {
      var node = new TreeBoxNode( this.stageList );
      node._wnIndex = i;
      node.setText( 0, (i + 1) + ". " + (this.steps[i].title.trim() || "Untitled stage") );
   }
   this.index = -1;
   this.selectStage( index );
   if ( index >= 0 ) this.stageList.currentNode = this.stageList.child( index );
   else this.titleEdit.enabled = this.detailEdit.enabled = false;
   this.rebuilding = false;
}

function wnAddCustomStage()
{
   if ( this.steps.length >= WN_STEP_LIMIT ) return;
   this.captureStage();
   var index = this.index < 0 ? this.steps.length : this.index + 1;
   this.steps.splice( index, 0, wnStep( wnCustomId( "step-" ), "", "" ) );
   this.rebuild( index );
}

function wnRemoveCustomStage()
{
   if ( this.index < 0 ) return;
   var index = this.index;
   this.steps.splice( index, 1 );
   this.rebuild( Math.min( index, this.steps.length - 1 ) );
}

function wnMoveCustomStage( offset )
{
   var index = this.index, next = index + offset;
   if ( index < 0 || next < 0 || next >= this.steps.length ) return;
   this.captureStage();
   this.steps.splice( next, 0, this.steps.splice( index, 1 )[0] );
   this.rebuild( next );
}

function wnRoutes( library )
{
   return WN_ROUTES.concat( library.map( function( template )
   { return [template.id, "Custom · " + template.name]; } ) );
}

function wnFindTemplate( library, route )
{
   for ( var i = 0; i < library.length; ++i )
      if ( library[i].id == route ) return library[i];
   return null;
}

function wnSaveTemplate( library, template )
{
   var replaced = false;
   for ( var i = 0; i < library.length; ++i )
      if ( library[i].id == template.id )
      {
         library[i] = template;
         replaced = true;
         break;
      }
   if ( !replaced ) library.push( template );
   wnWrite( "customWorkflows", JSON.stringify( library ) );
}

function wnEditTemplate( template )
{
   var dialog = wnCreateWorkflowEditor( template );
   if ( dialog.execute() && dialog.savedTemplate )
   {
      dialog.savedTemplate.id = template ? template.id : wnCustomId( "custom-" );
      return dialog.savedTemplate;
   }
}

function wnImportTemplate()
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
      return template;
   }
   catch ( e ) { new MessageBox( String( e.message || e ), "Import workflow" ).execute(); }
}

function wnExportTemplate( template )
{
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
}
