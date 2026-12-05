/* A pinned checklist uses a native PixInsight image window and needs no live script. */
var WN_PIN_PROPERTY = "WorkflowNavigator:Checklist";

function wnChecklistPayload( channels, workflow )
{
   return { key:wnProgressKey( channels, workflow ), title:workflow.family, channels:channels,
      stages:workflow.steps.map( function( step )
      { return { id:step.id, title:step.title, detail:step.detail }; } ) };
}

function wnReadPin( window )
{
   if ( !window || window.isNull ) return null;
   try
   {
      var value = window.mainView.propertyValue( WN_PIN_PROPERTY );
      var pin = value ? JSON.parse( String( value ) ) : null;
      return pin && typeof pin.key == "string" && typeof pin.title == "string"
         && Array.isArray( pin.stages ) && pin.stages.length ? pin : null;
   }
   catch ( e ) { return null; }
}

function wnPinWindow( key )
{
   var windows = ImageWindow.windows;
   for ( var i = 0; i < windows.length; ++i )
   {
      var pin = wnReadPin( windows[i] );
      if ( pin && pin.key == key ) return windows[i];
   }
   return null;
}

function wnPinTextLines( font, text, limit )
{
   var lines = [];
   while ( text.length )
   {
      var length = text.length;
      while ( length > 1 && font.width( text.slice( 0, length ) ) > limit ) --length;
      if ( length < text.length )
      {
         var space = text.lastIndexOf( " ", length );
         if ( space > 0 ) length = space;
      }
      lines.push( text.slice( 0, length ) );
      text = text.slice( length ).trim();
   }
   return lines;
}

function wnRenderPin( pin, progress )
{
   var font = new Font;
   var titleFont = new Font( font );
   titleFont.bold = true;
   var width = 400, header = font.height*4 + 24, rowPad = 10, rows = [], height = header + 8;
   var done = 0;
   for ( var i = 0; i < pin.stages.length; ++i )
   {
      var step = pin.stages[i];
      var lines = wnPinTextLines( font, (i+1) + ". " + step.title, width - 48 );
      var rowHeight = lines.length*font.height + rowPad;
      var checked = wnStepChecked( progress, step.id );
      rows.push( { lines:lines, height:rowHeight, checked:checked } );
      height += rowHeight;
      if ( checked ) ++done;
   }
   var bmp = new Bitmap( width, height );
   var graphics = new Graphics( bmp );
   try
   {
      graphics.fillRect( 0, 0, width, height, new Brush( 0xFF17212B ) );
      graphics.fillRect( 0, 0, width, header, new Brush( 0xFF223649 ) );
      graphics.font = titleFont;
      graphics.pen = new Pen( 0xFFEFF6FC );
      graphics.drawText( 14, font.height + 5, wnPinTextLines( titleFont, pin.title || "Checklist", width - 28 )[0] );
      graphics.font = font;
      graphics.pen = new Pen( 0xFFB6CADE );
      var context = pin.channels.join( "  " );
      graphics.drawText( 14, 2*font.height + 7, wnPinTextLines( font, context || "Workspace checklist", width - 28 )[0] );
      graphics.drawText( 14, 3*font.height + 9, done + " / " + pin.stages.length + " complete" );
      graphics.drawText( 14, 4*font.height + 11, "Edit with the checklist icon or Workflow Navigator." );
      var y = header + 4;
      for ( i = 0; i < rows.length; ++i )
      {
         var row = rows[i], checkY = y + Math.max( 3, Math.floor( (row.height - 11)/2 ) );
         if ( i % 2 === 0 )
            graphics.fillRect( 0, y, width, y+row.height, new Brush( 0xFF1E2C39 ) );
         graphics.pen = new Pen( row.checked ? 0xFF9CDEBB : 0xFFE4ECF4 );
         graphics.drawRect( 14, checkY, 25, checkY+11 );
         if ( row.checked )
         {
            graphics.drawLine( 16, checkY+6, 19, checkY+9 );
            graphics.drawLine( 19, checkY+9, 24, checkY+2 );
         }
         for ( var j = 0; j < row.lines.length; ++j )
            graphics.drawText( 34, y + 5 + font.ascent + j*font.height, row.lines[j] );
         y += row.height;
      }
   }
   finally { graphics.end(); }
   return bmp;
}

function wnStorePin( pin )
{
   wnWrite( "pinned/" + pin.key, JSON.stringify( pin ) );
}

function wnShowPin( pin, progress, reveal )
{
   var previous = wnPinWindow( pin.key );
   if ( !previous && !reveal ) return null;
   var checkedStages = pin.stages.filter( function( stage )
   {
      return wnStepChecked( progress, stage.id );
   } ).map( function( stage ){ return stage.id; } );
   var data = JSON.stringify( { key:pin.key, title:pin.title, channels:pin.channels,
      stages:pin.stages, checkedStages:checkedStages } );
   if ( previous && !reveal && JSON.stringify( wnReadPin( previous ) ) == data ) return previous;
   var bitmap = wnRenderPin( pin, progress );
   var window = previous;
   if ( !window || window.mainView.image.width != bitmap.width || window.mainView.image.height != bitmap.height )
   {
      var id = "Checklist_" + (wnCanonical( pin.title ).slice( 0, 35 ) || "Workspace");
      window = new ImageWindow( bitmap.width, bitmap.height, 3, 8, false, true, id );
   }

   var view = window.mainView;
   try
   {
      view.beginProcess( UndoFlag_NoSwapFile );
      try
      {
         if ( !view.setPropertyValue( WN_PIN_PROPERTY, data ) )
            throw new Error( "Unable to attach checklist data to the workspace view." );
         view.image.blend( bitmap );
      }
      finally { view.endProcess(); }
   }
   catch ( e )
   {
      if ( window !== previous ) window.forceClose();
      throw e;
   }
   wnStorePin( pin );

   if ( window !== previous )
   {
      if ( previous )
      {
         var position = previous.position, iconic = previous.iconic;
         previous.forceClose();
         window.show();
         window.position = position;
         if ( iconic && !reveal ) window.iconize();
      }
      else
      {
         window.show();
         window.zoomFactor = 1;
         window.fitWindow();
      }
   }
   if ( reveal )
   {
      if ( window.iconic ) window.deiconize();
      window.bringToFront();
   }
   return window;
}

function wnLoadPinned( key )
{
   try
   {
      var pin = JSON.parse( wnRead( "pinned/" + key ) || "null" );
      if ( pin && pin.key === key && Array.isArray( pin.stages ) && pin.stages.length ) return pin;
   }
   catch ( e ) {}
   return wnReadPin( wnPinWindow( key ) );
}

function WNPinnedChecklistDialog( pin, progress )
{
   this.__base__ = Dialog;
   this.__base__();
   var owner = this;
   this.windowTitle = "Checklist";
   this.pin = pin;
   this.progress = progress;
   this.changed = false;
   this.showPin = false;
   this.titleLabel = new Label( this );
   this.titleLabel.text = wnShort( pin.channels.join( "  " ) || pin.title, 54 );
   this.count = new Label( this );

   this.items = new TreeBox( this );
   this.items.numberOfColumns = 1;
   this.items.headerVisible = false;
   this.items.setMinSize( 330, 235 );
   for ( var i = 0; i < pin.stages.length; ++i )
   {
      var stage = pin.stages[i], node = new TreeBoxNode( this.items );
      node._wnIndex = i;
      node.setText( 0, (i+1) + ". " + stage.title );
      node.checkable = true;
      node.checked = wnStepChecked( this.progress, stage.id );
   }
   this.items.onNodeUpdated = function( node )
   {
      var stage = node && pin.stages[node._wnIndex];
      if ( !stage ) return;
      owner.progress[stage.id] = node.checked;
      owner.changed = true;
      wnWrite( pin.key, JSON.stringify( owner.progress ) );
      owner.updateStatus();
   };
   this.items.onNodeActivated = function( node )
   {
      var stage = node && pin.stages[node._wnIndex];
      if ( stage ) owner.detail.text = stage.detail || "";
   };
   this.items.onCurrentNodeUpdated = this.items.onNodeActivated;

   this.detail = new TextBox( this );
   this.detail.readOnly = true;
   this.detail.setMinHeight( 115 );
   this.detail.text = pin.stages[0].detail || "";
   this.detail.hide();

   var instructions = new CheckBox( this );
   instructions.text = "Instructions";
   instructions.onCheck = function( checked ){ owner.detail.visible = checked; };
   var show = new PushButton( this );
   show.text = "Show workspace checklist";
   show.onClick = function(){ owner.showPin = true; owner.ok(); };
   var close = new PushButton( this );
   close.text = "Done";
   close.onClick = function(){ owner.ok(); };

   var foot = new HorizontalSizer;
   foot.spacing = 6;
   foot.add( instructions );
   foot.addStretch();
   foot.add( show );
   foot.add( close );
   this.sizer = new VerticalSizer;
   this.sizer.margin = 10;
   this.sizer.spacing = 6;
   this.sizer.add( this.titleLabel );
   this.sizer.add( this.count );
   this.sizer.add( this.items, 100 );
   this.sizer.add( this.detail );
   this.sizer.add( foot );
   this.updateStatus();
   this.resize( 425, 335 );
}
WNPinnedChecklistDialog.prototype = new Dialog;

WNPinnedChecklistDialog.prototype.updateStatus = function()
{
   var progress = this.progress;
   var complete = this.pin.stages.filter( function( stage ){ return wnStepChecked( progress, stage.id ); } ).length;
   this.count.text = complete + " / " + this.pin.stages.length + " complete";
};

function wnEditPin( pin )
{
   var progress = wnLoadProgress( pin.key, "previousKeys" in pin ? pin.previousKeys : [] );
   // Older pins keep their saved progress key when reopened from an existing shortcut.
   var channels = "channels" in pin && Array.isArray( pin.channels ) ? pin.channels :
      ("combo" in pin ? wnExtractChannels( pin.combo ) : []);
   pin = { key:pin.key, title:pin.title, channels:channels, stages:pin.stages.filter( function( step )
   { return !wnIsStackInspection( step ); } ) };
   wnSyncProgress( pin, progress );
   wnShowPin( pin, progress, false );
   var dialog = new WNPinnedChecklistDialog( pin, progress );
   dialog.execute();
   if ( dialog.changed || dialog.showPin )
      wnShowPin( pin, dialog.progress, !!dialog.showPin );
}
