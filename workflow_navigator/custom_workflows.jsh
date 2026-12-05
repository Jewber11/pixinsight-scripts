/* Local text templates for the flowchart and checklist. */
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

function WNWorkflowEditor( template )
{
   this.__base__ = Dialog;
   this.__base__();
   this.windowTitle = template ? "Edit custom workflow" : "New custom workflow";
   var owner = this;
   this.steps = template ? wnValidateCustom( template ).steps : [];
   this.index = -1;

   this.nameEdit = new Edit( this );
   this.nameEdit.text = template ? template.name : "";
   var nameLabel = new Label( this );
   nameLabel.text = "Workflow name";
   var nameRow = new HorizontalSizer;
   nameRow.spacing = 6;
   nameRow.add( nameLabel );
   nameRow.add( this.nameEdit, 100 );

   this.stageList = new TreeBox( this );
   this.stageList.numberOfColumns = 1;
   this.stageList.headerVisible = true;
   this.stageList.setHeaderText( 0, "Stages" );
   this.stageList.setMinSize( 260, 290 );
   this.stageList.onCurrentNodeUpdated = function( node )
   {
      if ( node && !owner.rebuilding ) owner.selectStage( node._wnIndex );
   };

   this.titleEdit = new Edit( this );
   this.detailEdit = new TextBox( this );
   this.detailEdit.setMinSize( 400, 160 );
   this.laneCheck = new CheckBox( this );
   this.laneCheck.text = "Indent this stage in the flowchart";
   var titleLabel = new Label( this );
   titleLabel.text = "Stage title";
   var detailLabel = new Label( this );
   detailLabel.text = "Instructions";
   var editor = new VerticalSizer;
   editor.spacing = 6;
   editor.add( titleLabel );
   editor.add( this.titleEdit );
   editor.add( detailLabel );
   editor.add( this.detailEdit, 100 );
   editor.add( this.laneCheck );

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
   body.add( this.stageList, 40 );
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

   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 8;
   this.sizer.add( nameRow );
   this.sizer.add( body, 100 );
   this.sizer.add( tools );
   this.sizer.add( footer );
   if ( this.steps.length ) this.rebuild( 0 );
   else this.addStage();
   this.resize( 730, 430 );
}
WNWorkflowEditor.prototype = new Dialog;

WNWorkflowEditor.prototype.captureStage = function()
{
   if ( this.index < 0 ) return;
   var step = this.steps[this.index];
   step.title = this.titleEdit.text;
   step.detail = this.detailEdit.text;
   step.lane = this.laneCheck.checked ? 1 : 0;
   var node = this.stageList.child( this.index );
   if ( node ) node.setText( 0, (this.index + 1) + ". " + (step.title.trim() || "Untitled stage") );
};

WNWorkflowEditor.prototype.selectStage = function( index )
{
   if ( this.index == index ) return;
   this.captureStage();
   this.index = index;
   var step = this.steps[index];
   this.titleEdit.text = step ? step.title : "";
   this.detailEdit.text = step ? step.detail : "";
   this.laneCheck.checked = !!step && step.lane == 1;
   this.titleEdit.enabled = this.detailEdit.enabled = this.laneCheck.enabled = !!step;
};

WNWorkflowEditor.prototype.rebuild = function( index )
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
   else this.titleEdit.enabled = this.detailEdit.enabled = this.laneCheck.enabled = false;
   this.rebuilding = false;
};

WNWorkflowEditor.prototype.addStage = function()
{
   if ( this.steps.length >= WN_STEP_LIMIT ) return;
   this.captureStage();
   var index = this.index < 0 ? this.steps.length : this.index + 1;
   this.steps.splice( index, 0, wnStep( wnCustomId( "step-" ), "", "" ) );
   this.rebuild( index );
};

WNWorkflowEditor.prototype.removeStage = function()
{
   if ( this.index < 0 ) return;
   var index = this.index;
   this.steps.splice( index, 1 );
   this.rebuild( Math.min( index, this.steps.length - 1 ) );
};

WNWorkflowEditor.prototype.moveStage = function( offset )
{
   var index = this.index, next = index + offset;
   if ( index < 0 || next < 0 || next >= this.steps.length ) return;
   this.captureStage();
   this.steps.splice( next, 0, this.steps.splice( index, 1 )[0] );
   this.rebuild( next );
};
