#engine V8
#include <pjsr/DataType.jsh>
#include "guide_data.jsh"
#include "custom_workflows.jsh"
#include "process_history.jsh"
#include "workflow_engine.jsh"
#include "module_bridge.jsh"

if ( Parameters.has( "wnModuleAction" ) )
   wnModuleDispatch();
