# Workflow Navigator for PixInsight

The native process opens a small checklist you can leave beside your images.
Choose **Next step**, **Next 3 steps**, **Custom**, or **All steps**. Use
**Previous** and **Next** to browse without changing progress. **Current** jumps
to the first unchecked step. **Instructions** shows the selected step's details.

**Detect** reads channels from the open images. Choose a workflow from the
menu or use **Setup** to create, edit, import, or export a custom workflow.
Checkmarks and custom workflows are shared with the fallback script. On
PixInsight builds that expose process history, recognized operations update
checkmarks while the panel is open. You can still check or clear any step by hand.

## Linux x86-64 installation

The build targets PixInsight 1.9.4 Lockhart and an AVX2-capable x86-64 CPU.
Extract the ZIP to a permanent folder. Keep its `bin/` and `src/` directories
together. PixInsight requires a trusted signature for the module binary.

1. If you need a local signing key, open **Script → Development → SigningKeys**
   and generate a key for **Local Signing Identity**.
2. Open **Edit → Local Signing Identity** and register the key. Select the
   persistence option to keep the identity available across restarts.
3. Open **Script → Development → CodeSign** and sign
   `bin/WorkflowNavigator-pxm.so`. Keep the resulting `.xsgn` beside the binary.
4. Open **Process → Modules → Install Modules**, select the extracted
   `bin/` folder, and choose **Search**, then **Install**.
5. Open **Process → Utilities → WorkflowNavigator**.

Use **Script → Sam's Scripts → Workflow Navigator (Script Fallback)** on systems
without the module. Add the bundled `src/scripts/workflow_navigator` directory in
**Script → Feature Scripts** if the fallback is missing. The fallback supports
the scrollable workspace pin.

## Build

Run `./build.sh` from this directory. The build uses the PCL headers and static
library for your PixInsight version. If the matching static archive is missing,
it builds it from the installed PCL sources. Set `PCL_ROOT` to use another
SDK or `PCL_LIBRARY` to supply a matching archive. The ZIP and SHA-256 file are
written to `build/`.
