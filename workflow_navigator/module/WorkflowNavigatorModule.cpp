#include <pcl/ComboBox.h>
#include <pcl/Console.h>
#include <pcl/File.h>
#include <pcl/Font.h>
#include <pcl/GlobalSettings.h>
#include <pcl/Label.h>
#include <pcl/MetaModule.h>
#include <pcl/MetaProcess.h>
#include <pcl/ProcessImplementation.h>
#include <pcl/ProcessInterface.h>
#include <pcl/PushButton.h>
#include <pcl/Settings.h>
#include <pcl/Sizer.h>
#include <pcl/SpinBox.h>
#include <pcl/TextBox.h>
#include <pcl/Timer.h>
#include <pcl/TreeBox.h>

#include <algorithm>
#include <utility>
#include <vector>

#if defined( __PCL_LINUX ) || defined( __PCL_MACOSX )
#  include <dlfcn.h>
#endif

namespace
{
using namespace pcl;

constexpr int MaxCustomSteps = 200;
constexpr int MaxCompactRows = 10;

enum ViewMode { One, Three, Custom, All };

struct Route
{
   String id, label;
   bool operator==( const Route& ) const = default;
};

struct Step
{
   String id, title, detail;
   bool checked;
   bool operator==( const Step& ) const = default;
};

struct Workflow
{
   String channels, route, key, title;
   std::vector<Route> routes;
   std::vector<Step> steps;

   bool operator==( const Workflow& ) const = default;

   int FirstUnchecked() const
   {
      auto pending = std::find_if( steps.begin(), steps.end(), []( const Step& step ){ return !step.checked; } );
      return pending == steps.end() ? 0 : int( pending - steps.begin() );
   }
};

String Decode( String field )
{
   field.ReplaceString( "%09", "\t" );
   field.ReplaceString( "%0A", "\n" );
   field.ReplaceString( "%0D", "\r" );
   field.ReplaceString( "%25", "%" );
   return field;
}

Workflow ParseWorkflow( const String& result )
{
   StringList lines, fields;
   result.Break( lines, '\n' );
   if ( lines.IsEmpty() )
      throw Error( "Workflow Navigator returned no data." );
   lines[0].Break( fields, '\t' );
   if ( fields.Length() == 2 && fields[0] == "error" )
      throw Error( Decode( fields[1] ) );
   if ( fields.Length() != 5 || fields[0] != "WN1" )
      throw Error( "Update the Workflow Navigator companion scripts." );

   Workflow workflow{ Decode( fields[1] ), Decode( fields[2] ), Decode( fields[3] ), Decode( fields[4] ), {}, {} };
   for ( size_type i = 1; i < lines.Length(); ++i )
   {
      fields.Clear();
      lines[i].Break( fields, '\t' );
      if ( fields.Length() == 3 && fields[0] == "route" )
         workflow.routes.push_back( { Decode( fields[1] ), Decode( fields[2] ) } );
      else if ( fields.Length() == 5 && fields[0] == "step" )
         workflow.steps.push_back( { Decode( fields[1] ), Decode( fields[2] ), Decode( fields[3] ), fields[4] == "1" } );
      else
         throw Error( "Invalid workflow data. Update the Workflow Navigator companion scripts." );
   }
   if ( workflow.routes.empty() || workflow.steps.size() > MaxCustomSteps )
      throw Error( "Invalid workflow data. Update the Workflow Navigator companion scripts." );
   return workflow;
}

String CompanionPath()
{
   const String suffix = "/scripts/workflow_navigator/WorkflowNavigatorEngine.js";
#if defined( __PCL_LINUX ) || defined( __PCL_MACOSX )
   // The installable bundle places bin and src beside each other.
   Dl_info info{};
   if ( dladdr( reinterpret_cast<void*>( &CompanionPath ), &info ) && info.dli_fname != nullptr )
   {
      String bundled = File::ExtractDirectory( String::UTF8ToUTF16( info.dli_fname ) ) + "/../src" + suffix;
      if ( File::Exists( bundled ) )
         return File::FullPath( bundled );
   }
#endif
   String installed = PixInsightSettings::GlobalString( "Application/SrcDirectory" ) + suffix;
   if ( File::Exists( installed ) )
      return File::FullPath( installed );
   throw Error( "Install the Workflow Navigator companion scripts." );
}

class TemporaryResponse
{
public:
   TemporaryResponse()
      : path( File::UniqueFileName( File::SystemTempDirectory(), 24, "WorkflowNavigator-", ".txt" ) )
   {
      File::EnsureNewUniqueFile( path );
   }

   ~TemporaryResponse()
   {
      try
      {
         File::Remove( path );
      }
      catch ( ... )
      {
      }
   }

   String path;
};

Workflow ReadWorkflow( const String& action, const Workflow& previous, const String& value, bool checked )
{
   TemporaryResponse response;
   StringKeyValueList arguments;
   arguments.Add( StringKeyValue( "wnModuleAction", action ) );
   arguments.Add( StringKeyValue( "channels", previous.channels ) );
   arguments.Add( StringKeyValue( "key", previous.key ) );
   arguments.Add( StringKeyValue( "value", value ) );
   arguments.Add( StringKeyValue( "checked", checked ? "1" : "0" ) );
   arguments.Add( StringKeyValue( "wnModuleOutput", response.path ) );

   Console().ExecuteScriptGlobal( CompanionPath(), arguments );
   IsoString result = File::ReadTextFile( response.path );
   if ( result.IsEmpty() )
      throw Error( "Workflow Navigator returned no data. Check the Process Console." );
   return ParseWorkflow( result.UTF8ToUTF16() );
}

class NavigatorProcess;

class NavigatorInterface final : public ProcessInterface
{
public:
   explicit NavigatorInterface( NavigatorProcess& process )
      : m_process( process )
   {
   }

   IsoString Id() const override { return "WorkflowNavigator"; }
   MetaProcess* Process() const override;
   InterfaceFeatures Features() const override { return InterfaceFeatures(); }
   bool IsInstanceGenerator() const override { return false; }
   bool WantsImageNotifications() const override { return true; }

   bool Launch( const MetaProcess& process, const ProcessImplementation*, bool& dynamic, unsigned& ) override
   {
      if ( &process != Process() )
         return false;
      dynamic = false;
      if ( !m_ui )
      {
         m_ui = new Controls( *this );
         int mode = One, count = 5;
         Settings::Read( "ViewMode", mode );
         Settings::Read( "CustomCount", count );
         m_mode = ViewMode( std::clamp( mode, int( One ), int( All ) ) );
         m_customCount = std::clamp( count, 1, MaxCustomSteps );
         m_ui->mode.SetCurrentItem( m_mode );
         m_ui->customCount.SetValue( m_customCount );
         SetWindowTitle( "Workflow Navigator" );
         SetSizer( m_ui->layout );
         m_detectOnRefresh = true;
         Render();
      }
      m_ui->refreshTimer.Start();
      return true;
   }

   ~NavigatorInterface() override
   {
      delete m_ui;
   }

   void ImageCreated( const View& ) override { QueueRefresh(); }
   void ImageUpdated( const View& ) override { QueueRefresh(); }

private:
   struct Controls
   {
      explicit Controls( NavigatorInterface& owner )
         : route( owner ), detect( "Detect", Bitmap(), owner ), setup( "Setup", Bitmap(), owner ),
           mode( owner ), customCount( owner ), instructions( "Instructions", Bitmap(), owner ),
           status( String(), owner ), steps( owner ), previous( "Previous", Bitmap(), owner ),
           current( "Current", Bitmap(), owner ), next( "Next", Bitmap(), owner ), detail( String(), owner ),
           newWorkflow( "New", Bitmap(), owner ), editWorkflow( "Edit", Bitmap(), owner ),
           importWorkflow( "Import", Bitmap(), owner ), exportWorkflow( "Export", Bitmap(), owner )
      {
         route.SetToolTip( "Select a workflow for these channels." );
         route.SetScaledMinWidth( 140 );
         route.OnItemSelected( (ComboBox::item_event_handler)&NavigatorInterface::RouteSelected, owner );
         detect.SetToolTip( "Use the channels in the currently open images." );
         setup.SetToolTip( "Manage custom workflows." );

         for ( const char* text : { "Next step", "Next 3 steps", "Custom", "All steps" } )
            mode.AddItem( text );
         mode.OnItemSelected( (ComboBox::item_event_handler)&NavigatorInterface::ModeSelected, owner );
         customCount.SetRange( 1, MaxCustomSteps );
         customCount.SetToolTip( "Number of steps in a page." );
         customCount.OnValueUpdated( (SpinBox::value_event_handler)&NavigatorInterface::CountUpdated, owner );

         steps.SetNumberOfColumns( 1 );
         steps.HideHeader();
         steps.DisableRootDecoration();
         steps.SetScaledMinWidth( 255 );
         steps.OnNodeUpdated( (TreeBox::node_event_handler)&NavigatorInterface::StepUpdated, owner );
         steps.OnCurrentNodeUpdated( (TreeBox::node_navigation_event_handler)&NavigatorInterface::StepSelected, owner );
         detail.SetReadOnly();
         detail.SetScaledFixedHeight( 112 );
         detail.Hide();

         previous.SetToolTip( "View the previous page." );
         current.SetToolTip( "Jump to the first unchecked step." );
         next.SetToolTip( "View the next page." );

         for ( PushButton* button : { &detect, &setup, &instructions, &previous, &current, &next,
                                     &newWorkflow, &editWorkflow, &importWorkflow, &exportWorkflow } )
            button->OnClick( (Button::click_event_handler)&NavigatorInterface::ButtonClicked, owner );

         routeRow.SetSpacing( 4 );
         routeRow.Add( route, 1 );
         routeRow.Add( detect );
         routeRow.Add( setup );

         viewRow.SetSpacing( 4 );
         viewRow.Add( mode );
         viewRow.Add( customCount );
         viewRow.AddStretch();
         viewRow.Add( instructions );

         navRow.SetSpacing( 4 );
         navRow.Add( previous );
         navRow.Add( current );
         navRow.Add( next );
         navRow.AddStretch();

         setupRow.SetSpacing( 4 );
         setupRow.Add( newWorkflow );
         setupRow.Add( editWorkflow );
         setupRow.Add( importWorkflow );
         setupRow.Add( exportWorkflow );
         setupRow.AddStretch();
         ShowSetup( false );

         layout.SetMargin( 6 );
         layout.SetSpacing( 4 );
         layout.Add( routeRow );
         layout.Add( setupRow );
         layout.Add( viewRow );
         layout.Add( status );
         layout.Add( steps, 1 );
         layout.Add( navRow );
         layout.Add( detail );

         refreshTimer.SetSingleShot();
         refreshTimer.SetInterval( 0.45 );
         refreshTimer.OnTimer( (Timer::timer_event_handler)&NavigatorInterface::RefreshElapsed, owner );
         redrawTimer.SetSingleShot();
         redrawTimer.SetInterval( 0.02 );
         redrawTimer.OnTimer( (Timer::timer_event_handler)&NavigatorInterface::RedrawElapsed, owner );
      }

      void ShowSetup( bool visible )
      {
         for ( PushButton* button : { &newWorkflow, &editWorkflow, &importWorkflow, &exportWorkflow } )
            button->SetVisible( visible );
      }

      VerticalSizer layout;
      HorizontalSizer routeRow, setupRow, viewRow, navRow;
      ComboBox route;
      PushButton detect, setup;
      ComboBox mode;
      SpinBox customCount;
      PushButton instructions;
      Label status;
      TreeBox steps;
      PushButton previous, current, next;
      TextBox detail;
      PushButton newWorkflow, editWorkflow, importWorkflow, exportWorkflow;
      Timer refreshTimer, redrawTimer;
   };

   NavigatorProcess& m_process;
   Controls* m_ui = nullptr;
   Workflow m_workflow;
   ViewMode m_mode = One;
   int m_customCount = 5;
   int m_first = 0;
   int m_displayedFirst = 0;
   bool m_follow = true;
   bool m_loading = false;
   bool m_rendering = false;
   bool m_setup = false;
   bool m_instructions = false;
   bool m_ready = false;
   bool m_detectOnRefresh = false;
   String m_error;

   int StepCount() const { return int( m_workflow.steps.size() ); }

   int PageSize() const
   {
      if ( m_mode == All )
         return std::max( 1, StepCount() );
      if ( m_mode == Custom )
         return m_customCount;
      return m_mode == Three ? 3 : 1;
   }

   void QueueRefresh()
   {
      if ( m_ui && m_ready && !m_loading && IsVisible() )
         m_ui->refreshTimer.Start();
   }

   void RefreshElapsed( Timer& )
   {
      if ( IsVisible() )
      {
         bool detect = std::exchange( m_detectOnRefresh, false );
         Run( detect ? "detect" : "refresh" );
      }
   }

   void RedrawElapsed( Timer& ) { Render(); }

   void Run( const String& action, const String& value = String(), bool checked = false )
   {
      if ( m_loading )
         return;
      m_loading = true;
      bool deferRender = action == "check";
      try
      {
         Workflow next = ReadWorkflow( action, m_workflow, value, checked );
         if ( action == "refresh" && m_ready && m_error.IsEmpty() && next == m_workflow )
         {
            m_loading = false;
            return;
         }
         if ( next.key != m_workflow.key || action == "detect" )
            m_follow = true;
         m_workflow = std::move( next );
         m_ready = true;
         m_error.Clear();
         if ( m_follow )
            m_first = m_workflow.FirstUnchecked();
      }
      catch ( const Exception& e )
      {
         m_error = e.Message();
      }
      m_loading = false;
      if ( deferRender )
         m_ui->redrawTimer.Start();
      else
         Render();
   }

   void Render()
   {
      m_rendering = true;
      int previousWidth = Width();
      int previousHeight = Height();
      int size = StepCount();
      int count = PageSize();

      if ( size == 0 )
         m_first = 0;
      else
         m_first = std::clamp( m_first, 0, size - 1 );
      m_displayedFirst = m_mode == All ? 0 : m_first;
      int end = std::min( m_displayedFirst + count, size );
      int checked = int( std::count_if( m_workflow.steps.begin(), m_workflow.steps.end(),
                                        []( const Step& step ){ return step.checked; } ) );

      int selection = 0;
      String selectedId;
      if ( auto* node = m_ui->steps.CurrentNode() )
         selectedId = node->ToolTip( 0 );
      m_ui->route.Clear();
      for ( const Route& route : m_workflow.routes )
      {
         if ( route.id == m_workflow.route )
            selection = m_ui->route.NumberOfItems();
         m_ui->route.AddItem( route.label );
      }
      if ( !m_workflow.routes.empty() )
         m_ui->route.SetCurrentItem( selection );

      String context = m_workflow.channels;
      context.ReplaceString( ",", "  " );
      m_ui->route.SetToolTip( context.IsEmpty() ? "No channels detected." : "Channels: " + context );
      m_ui->customCount.SetVisible( m_mode == Custom );
      m_ui->previous.Enable( m_mode != All && m_first > 0 );
      m_ui->next.Enable( m_mode != All && end < size );
      m_ui->current.Enable( size > 0 );
      m_ui->instructions.Enable( size > 0 );
      m_ui->editWorkflow.Enable( m_workflow.route.StartsWith( "custom-" ) );
      m_ui->exportWorkflow.Enable( m_workflow.route.StartsWith( "custom-" ) );

      String status;
      if ( !m_error.IsEmpty() )
      {
         status = "Workflow unavailable";
         m_ui->status.SetToolTip( m_error );
      }
      else if ( size == 0 )
      {
         status = "Open images or choose a workflow.";
         m_ui->status.SetToolTip( String() );
      }
      else
      {
         status = String().Format( "%d-%d / %d   %d complete", m_displayedFirst + 1, end, size, checked );
         m_ui->status.SetToolTip( m_workflow.title );
      }
      m_ui->status.SetText( status );

      m_ui->steps.Clear();
      TreeBox::Node* selected = nullptr;
      for ( int i = m_displayedFirst; i < end; ++i )
      {
         const Step& step = m_workflow.steps[i];
         auto* node = new TreeBox::Node( m_ui->steps );
         node->SetText( 0, String().Format( "%d. ", i + 1 ) + step.title );
         node->SetToolTip( 0, step.title );
         node->SetCheckable();
         node->Check( step.checked );
         if ( step.title == selectedId )
            selected = node;
      }
      if ( selected == nullptr && size > 0 )
         selected = m_ui->steps[m_mode == All && m_follow ? m_first : 0];
      if ( selected )
         m_ui->steps.SetCurrentNode( selected );

      m_ui->steps.AdjustColumnWidthToContents( 0 );
      int lineHeight = m_ui->steps.Font().Height() + LogicalPixelsToPhysical( 6 );
      int visibleRows = std::clamp( end - m_displayedFirst, 1, MaxCompactRows );
      int listHeight = lineHeight*visibleRows + LogicalPixelsToPhysical( 6 );
      if ( m_mode == All )
      {
         m_ui->steps.SetMaxHeight( int_max );
         m_ui->steps.SetMinHeight( listHeight );
      }
      else
         m_ui->steps.SetFixedHeight( listHeight );
      m_ui->detail.SetVisible( m_instructions && size > 0 );
      UpdateDetail();

      AdjustToContents();
      Resize( std::max( previousWidth, Width() ), m_mode == All ? std::max( previousHeight, Height() ) : Height() );
      m_rendering = false;
   }

   void UpdateDetail()
   {
      if ( !m_instructions )
         return;
      int row = m_ui->steps.ChildIndex( m_ui->steps.CurrentNode() );
      const int step = m_displayedFirst + row;
      if ( row >= 0 && step < StepCount() )
      {
         const Step& entry = m_workflow.steps[step];
         m_ui->detail.SetPlainText( entry.title + "\n\n" + entry.detail );
      }
      else
         m_ui->detail.Clear();
   }

   void RouteSelected( ComboBox&, int index )
   {
      if ( !m_rendering && !m_loading && index >= 0 && index < int( m_workflow.routes.size() ) )
         Run( "route", m_workflow.routes[index].id );
   }

   void ModeSelected( ComboBox&, int index )
   {
      if ( m_rendering || index < One || index > All )
         return;
      m_mode = ViewMode( index );
      Settings::Write( "ViewMode", index );
      Render();
   }

   void CountUpdated( SpinBox&, int count )
   {
      if ( m_rendering )
         return;
      m_customCount = count;
      Settings::Write( "CustomCount", count );
      Render();
   }

   void StepSelected( TreeBox&, TreeBox::Node&, TreeBox::Node& )
   {
      if ( !m_rendering )
         UpdateDetail();
   }

   void StepUpdated( TreeBox& tree, TreeBox::Node& node, int )
   {
      if ( m_rendering || m_loading )
         return;
      int row = tree.ChildIndex( &node );
      if ( row < 0 || m_displayedFirst + row >= StepCount() )
         return;
      const Step& step = m_workflow.steps[m_displayedFirst + row];
      if ( step.checked != node.IsChecked() )
         Run( "check", step.id, node.IsChecked() );
   }

   void ButtonClicked( Button& button, bool )
   {
      if ( m_loading )
         return;
      if ( &button == &m_ui->detect )
         return Run( "detect" );
      if ( &button == &m_ui->newWorkflow )
         return Run( "new" );
      if ( &button == &m_ui->editWorkflow )
         return Run( "edit" );
      if ( &button == &m_ui->importWorkflow )
         return Run( "import" );
      if ( &button == &m_ui->exportWorkflow )
         return Run( "export" );

      if ( &button == &m_ui->setup )
      {
         m_setup = !m_setup;
         m_ui->ShowSetup( m_setup );
      }
      else if ( &button == &m_ui->instructions )
         m_instructions = !m_instructions;
      else if ( &button == &m_ui->current )
      {
         m_follow = true;
         m_first = m_workflow.FirstUnchecked();
      }
      else
      {
         m_follow = false;
         m_first += &button == &m_ui->previous ? -PageSize() : PageSize();
      }
      Render();
   }
};

class NavigatorInstance final : public ProcessImplementation
{
public:
   explicit NavigatorInstance( const MetaProcess* process )
      : ProcessImplementation( process )
   {
   }

   bool CanExecuteOn( const View&, String& whyNot ) const override
   {
      whyNot = "Workflow Navigator tracks processing steps.";
      return false;
   }

   bool CanExecuteGlobal( String& ) const override { return true; }

   bool ExecuteGlobal() override
   {
      LaunchInterface();
      return true;
   }
};

class NavigatorProcess final : public MetaProcess
{
public:
   NavigatorProcess()
      : m_interface( new NavigatorInterface( *this ) )
   {
   }

   IsoString Id() const override { return "WorkflowNavigator"; }
   IsoString Categories() const override { return "Utilities"; }
   uint32 Version() const override { return 0x100; }
   String Description() const override { return "Browse and check off a PixInsight processing workflow."; }
   bool CanProcessViews() const override { return false; }
   bool CanProcessGlobal() const override { return true; }
   ProcessInterface* DefaultInterface() const override { return m_interface; }
   ProcessImplementation* Create() const override { return new NavigatorInstance( this ); }
   ProcessImplementation* Clone( const ProcessImplementation& other ) const override
   {
      return dynamic_cast<const NavigatorInstance*>( &other ) ? Create() : nullptr;
   }

private:
   NavigatorInterface* m_interface;
};

MetaProcess* NavigatorInterface::Process() const { return &m_process; }

class NavigatorModule final : public MetaModule
{
public:
   const char* Version() const override { return PCL_MODULE_VERSION( 01, 00, 00, 0001, eng ); }
   IsoString Name() const override { return "WorkflowNavigator"; }
   String Description() const override { return "Workflow Navigator checklist"; }
   String OriginalFileName() const override
   {
#if defined( __PCL_WINDOWS )
      return "WorkflowNavigator-pxm.dll";
#elif defined( __PCL_MACOSX )
      return "WorkflowNavigator-pxm.dylib";
#else
      return "WorkflowNavigator-pxm.so";
#endif
   }
   void GetReleaseDate( int& year, int& month, int& day ) const override
   {
      year = 2026;
      month = 12;
      day = 5;
   }
};
}

PCL_MODULE_EXPORT pcl::int32 InstallPixInsightModule( pcl::int32 mode )
{
   new NavigatorModule;
   if ( mode == pcl::InstallMode::FullInstall )
      new NavigatorProcess;
   return 0;
}
