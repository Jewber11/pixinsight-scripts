/* A pinned checklist uses a native PixInsight image window and needs no live script. */
var WN_PIN_PROPERTY = "WorkflowNavigator:Checklist";
var WN_PIN_MODES = ["one", "three", "custom", "all"];
var wnPinMinimumHeight = 0;

function wnChecklistPayload( channels, workflow )
{
   var key = wnProgressKey( channels, workflow ), previous = wnLoadPinned( key );
   return { key:key, title:workflow.family, channels:channels, view:wnPinView( previous && previous.view ),
      stages:workflow.steps.map( function( step )
      { return { id:step.id, title:step.title, detail:step.detail }; } ) };
}

function wnPinView( view )
{
   var count = view && Number( view.count );
   return { mode:view && WN_PIN_MODES.indexOf( view.mode ) >= 0 ? view.mode : "one",
      count:count >= 1 && count <= WN_STEP_LIMIT ? Math.floor( count ) : 5 };
}

function WNPinViewControls( parent )
{
   var label = new Label( parent );
   label.text = "Pinned view";
   this.mode = new ComboBox( parent );
   ["Next step", "Next 3 steps", "Custom", "All steps"].forEach( function( name )
   {
      this.mode.addItem( name );
   }, this );
   this.count = new SpinBox( parent );
   this.count.setRange( 1, WN_STEP_LIMIT );
   this.count.toolTip = "Number of steps visible in the pinned checklist.";
   var controls = this;
   this.mode.onItemSelected = function( index ){ controls.count.enabled = WN_PIN_MODES[index] == "custom"; };
   this.sizer = new HorizontalSizer;
   this.sizer.spacing = 6;
   this.sizer.add( label );
   this.sizer.add( this.mode );
   this.sizer.add( this.count );
   this.sizer.addStretch();
}

WNPinViewControls.prototype.set = function( view )
{
   this.mode.currentItem = WN_PIN_MODES.indexOf( view.mode );
   this.count.value = view.count;
   this.count.enabled = view.mode == "custom";
};

WNPinViewControls.prototype.get = function()
{
   return wnPinView( { mode:WN_PIN_MODES[this.mode.currentItem], count:this.count.value } );
};

function wnFirstPinStep( pin, checkedStages )
{
   for ( var i = 0; i < pin.stages.length; ++i )
      if ( checkedStages.indexOf( pin.stages[i].id ) < 0 ) return i;
   return 0;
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

function wnMinimumPinViewport()
{
   if ( !wnPinMinimumHeight )
   {
      // PixInsight clamps the native frame to a platform-dependent minimum.
      var probe = new ImageWindow( 64, 512, 1, 8, false, false, "ChecklistSizing" );
      try
      {
         probe.show();
         probe.zoomFactor = 1;
         probe.height = 1;
         wnPinMinimumHeight = Math.max( 1, probe.visibleViewportRect.height );
      }
      finally { probe.forceClose(); }
   }
   return wnPinMinimumHeight;
}

function wnRenderPin( pin, checkedStages, start )
{
   var font = new Font;
   var titleFont = new Font( font );
   titleFont.bold = true;
   var width = Math.max( 244, 22*font.width( "0" ) );
   var view = pin.view, all = view.mode == "all";
   var header = all ? font.height*2 + 10 : 0;
   var rowPad = 6, rows = [], height = header, rowHeight = Math.max( 30, font.height + rowPad );
   var top = 0;
   var limit = all ? pin.stages.length : (view.mode == "custom" ? view.count : (view.mode == "three" ? 3 : 1));
   limit = Math.min( limit, pin.stages.length );
   for ( var i = 0; i < pin.stages.length; ++i )
   {
      var step = pin.stages[i];
      var lines = wnPinTextLines( font, (i+1) + ". " + step.title, width - 38 );
      var checked = checkedStages.indexOf( step.id ) >= 0;
      var textHeight = lines.length*font.height + rowPad;
      rowHeight = Math.max( rowHeight, textHeight );
      rows.push( { lines:lines, height:textHeight, checked:checked } );
   }
   var pageHeight = all ? 0 : Math.max( wnMinimumPinViewport(), limit*rowHeight );
   // Keep each group within one scrollbar page, with the first unchecked step
   // at the top of its page. Earlier steps stay available by scrolling upward.
   for ( var first = 0; first < rows.length; first = end )
   {
      var end = Math.min( first + limit, first < start ? start : rows.length );
      var y = height;
      if ( first == start ) top = height;
      for ( i = first; i < end; ++i )
      {
         if ( !all ) rows[i].height = rowHeight;
         rows[i].y = y;
         y += rows[i].height;
      }
      height = all ? y : height + pageHeight;
   }
   var bmp = new Bitmap( width, height );
   var graphics = new Graphics( bmp );
   try
   {
      graphics.fillRect( 0, 0, width, height, new Brush( 0xFF17212B ) );
      if ( all )
      {
         graphics.fillRect( 0, 0, width, header, new Brush( 0xFF223649 ) );
         graphics.font = titleFont;
         graphics.pen = new Pen( 0xFFEFF6FC );
         graphics.drawText( 8, font.height + 3, wnPinTextLines( titleFont, pin.title || "Checklist", width - 16 )[0] );
         graphics.pen = new Pen( 0xFFB6CADE );
         graphics.font = font;
         graphics.drawText( 8, 2*font.height + 4, checkedStages.length + " / " + pin.stages.length + " complete" );
      }
      graphics.font = font;
      for ( i = 0; i < rows.length; ++i )
      {
         var row = rows[i], y = row.y, checkY = y + Math.max( 3, Math.floor( (row.height - 11)/2 ) );
         if ( i % 2 === 0 )
            graphics.fillRect( 0, y, width, y+row.height, new Brush( 0xFF1E2C39 ) );
         graphics.pen = new Pen( row.checked ? 0xFF9CDEBB : 0xFFE4ECF4 );
         graphics.drawRect( 8, checkY, 19, checkY+11 );
         if ( row.checked )
         {
            graphics.drawLine( 10, checkY+6, 13, checkY+9 );
            graphics.drawLine( 13, checkY+9, 18, checkY+2 );
         }
         var textY = y + Math.floor( (row.height - row.lines.length*font.height)/2 ) + font.ascent;
         for ( var j = 0; j < row.lines.length; ++j )
            graphics.drawText( 26, textY + j*font.height, row.lines[j] );
      }
   }
   finally { graphics.end(); }
   return { bitmap:bmp, top:top, visibleHeight:pageHeight || height };
}

function wnStorePin( pin )
{
   wnWrite( "pinned/" + pin.key, JSON.stringify( pin ) );
}

function wnShowPin( pin, progress, reveal )
{
   var previous = wnPinWindow( pin.key );
   if ( !previous && !reveal ) return null;
   pin.view = wnPinView( pin.view );
   var checkedStages = pin.stages.filter( function( stage )
   {
      return wnStepChecked( progress, stage.id );
   } ).map( function( stage ){ return stage.id; } );
   var data = JSON.stringify( { key:pin.key, title:pin.title, channels:pin.channels, view:pin.view,
      stages:pin.stages, checkedStages:checkedStages } );
   var oldPin = wnReadPin( previous );
   if ( previous && JSON.stringify( oldPin ) == data )
   {
      if ( reveal ) wnRevealPin( previous );
      return previous;
   }
   var start = pin.view.mode == "all" ? 0 : wnFirstPinStep( pin, checkedStages );
   var layout = wnRenderPin( pin, checkedStages, start ), bitmap = layout.bitmap;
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

   var replaced = window !== previous;
   var position = previous && previous.position;
   var iconic = previous && previous.iconic;
   if ( replaced )
   {
      if ( previous ) previous.forceClose();
      window.show();
   }
   if ( replaced || JSON.stringify( oldPin.view ) != JSON.stringify( pin.view ) ||
        (pin.view.mode != "all" && start != wnFirstPinStep( oldPin, oldPin.checkedStages || [] )) )
   {
      if ( window.iconic ) window.deiconize();
      window.zoomFactor = 1;
      window.fitWindow();
      if ( layout.visibleHeight < bitmap.height )
      {
         // The visible viewport excludes the frame and scroll bars.
         var viewport = window.visibleViewportRect;
         window.height -= Math.max( 0, viewport.height - layout.visibleHeight );
         window.width += bitmap.width - window.visibleViewportRect.width;
      }
      if ( window.visibleViewportRect.height < bitmap.height )
         window.viewportPosition = new Point( 0, layout.top );
      if ( position ) window.position = position;
      if ( iconic && !reveal ) window.iconize();
   }
   if ( reveal ) wnRevealPin( window );
   return window;
}

function wnRevealPin( window )
{
   if ( window.iconic ) window.deiconize();
   window.bringToFront();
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
   this.pinView = new WNPinViewControls( this );
   this.pinView.set( pin.view );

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
   this.sizer.add( this.pinView.sizer );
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
   { return !wnIsStackInspection( step ); } ), view:wnPinView( pin.view ) };
   if ( !pin.stages.length ) return;
   wnSyncProgress( pin, progress );
   wnShowPin( pin, progress, false );
   var dialog = new WNPinnedChecklistDialog( pin, progress );
   dialog.execute();
   var view = dialog.pinView.get();
   var viewChanged = view.mode != pin.view.mode || view.count != pin.view.count;
   if ( viewChanged )
   {
      pin.view = view;
      wnStorePin( pin );
   }
   if ( dialog.changed || dialog.showPin || viewChanged )
      wnShowPin( pin, dialog.progress, !!dialog.showPin );
}
