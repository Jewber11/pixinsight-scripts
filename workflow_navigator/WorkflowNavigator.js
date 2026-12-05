#include <pjsr/Sizer.jsh>
#include <pjsr/DataType.jsh>
#include <pjsr/UndoFlag.jsh>
#include "guide_data.jsh"
#include "custom_workflows.jsh"
#include "workspace_checklist.jsh"
#include "process_history.jsh"
#include "workflow_engine.jsh"

#feature-id    Sam's Scripts > Workflow Navigator (Script Fallback)
#feature-info  Compact processing checklists with workspace channel detection, manual workflow selection, and native workspace pins.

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
   this.routes = wnRoutes( this.customWorkflows );
   this.routeCombo.clear();
   for ( var i = 0; i < this.routes.length; ++i )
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
   return route ? wnFindTemplate( this.customWorkflows, route[0] ) : null;
};

WorkflowNavigatorDialog.prototype.saveCustomWorkflow = function( template )
{
   wnSaveTemplate( this.customWorkflows, template );
   this.refreshRoutes( template.id );
   this.setRoute( template.id );
};

WorkflowNavigatorDialog.prototype.editCustomWorkflow = function( edit )
{
   var template = edit ? this.selectedTemplate() : null;
   if ( edit && !template ) return;
   var updated = wnEditTemplate( template );
   if ( updated ) this.saveCustomWorkflow( updated );
};

WorkflowNavigatorDialog.prototype.importCustomWorkflow = function()
{
   var template = wnImportTemplate();
   if ( template ) this.saveCustomWorkflow( template );
};

WorkflowNavigatorDialog.prototype.exportCustomWorkflow = function()
{
   var template = this.selectedTemplate();
   wnExportTemplate( template );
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
