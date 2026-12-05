# Personal PixInsight scripts

`build-pixinsight-repository.sh` packages the scripts and their includes.
Directory layout stays intact inside `src/scripts`.

Build after adding or changing scripts:

```bash
./build-pixinsight-repository.sh
```

Commit and push `pixinsight-repository/` to a public GitHub repository. Add this URL
to PixInsight:

```text
https://raw.githubusercontent.com/Jewber11/pixinsight-scripts/main/pixinsight-repository/
```

PixInsight needs an HTTP/HTTPS repository URL. It cannot update directly from this
local filesystem directory.

Keep the trailing `/`. In PixInsight use:

1. `Resources > Updates > Manage Repositories > Add`
2. Add the URL.
3. `Resources > Updates > Check for Updates`.
4. Apply changes and restart PixInsight.

Every script needs a `#feature-id` directive to appear in the Script menu.

## Workflow Navigator

Open `Process > Utilities > WorkflowNavigator` for the compact native checklist. See the [module installation and build guide](workflow_navigator/module/README.md). Use `Script > Sam's Scripts > Workflow Navigator (Script Fallback)` without the module.

Navigator reads filter tags, view identifiers, and filenames from open PixInsight images. Common labels such as `L`, `Lum`, `Luminance`, `Ha`, `Halpha`, and `H-alpha` map to the same channel within each family. Open the masters you want to work on together before launching Navigator.

**Auto (recommended)** chooses SHO when the three narrowband channels are present, broadband or LRGB when color data is present, and HOO for H-alpha and OIII or a dual-band stack without separate broadband color. Use **Workflow** to select Galaxy, IFN / Dust / Reflection, SHO, HOO, or Broadband / OSC directly. The selected workflow and its checkmarks are saved by detected channel set. Enable **Instructions** to read the selected stage.

The bundled guide text comes from the four Markdown workflows in `~/Desktop/pi_processing/workflows` and covers galaxy LRGB/Ha, SHO, HOO/SNR, and IFN/dust/reflection. RGB, OSC, HaRGB, HaOIIIRGB, and OSC plus dual-band stacks use a broadband or emission adaptation.

LRGB starts with RGB and stretches RGB and L on separate branches. For broadband plus narrowband, the guide walks through linear continuum subtraction for each emission filter, a separate stretch for each line map, and a masked PixelMath blend into stretched RGB. When there is an L master, apply it to that RGB afterward using ChannelCombination in CIE L*a*b* mode with only L* enabled.

In **Setup**, use **New custom** to create a checklist. Give it a name, then add, remove, or reorder stages and enter their instructions. Use **Edit custom** to revise the selected template. **Export JSON** saves a shareable template file and **Import JSON** adds a copy to your local workflow library. Custom workflows can also be opened without any stacks loaded.

### Script fallback workspace pin

Choose **Next step**, **Next 3 steps**, **Custom**, or **All steps** under **Pinned view**, then click **Pin to workspace**. The pin starts at the first unchecked step in compact modes. Use the image window's vertical scrollbar to browse forward or backward without marking steps complete or installing a module. Move the pin beside your images or minimize it to a workspace icon.

On PixInsight versions that expose process instances in image history, Navigator checks for recognized operations on open workspace images when you reopen the editor. Matches such as SPCC, StarXTerminator, and the first GHS pass are saved to the checklist and reflected in the pinned view. Manually cleared checkmarks stay clear. Review stages that require a judgment call, a separate pass, or a script that leaves no recognizable image history.

To change the pinned view or check off steps, activate the pin and run **Workflow Navigator (Script Fallback)** again. You can also drag the blue **New Instance** triangle onto the workspace to create a shortcut to the editor.

Workflow sequencing was cross-checked against the tool authors' current guidance: [BlurXTerminator](https://www.rc-astro.com/blurxterminator-technical-manual/) on linear data before denoising, with Correct Only before SPCC for broadband color; [StarXTerminator](https://www.rc-astro.com/starxterminator-usage-notes/) before GHS and with Unscreen off for linear star extraction; [NoiseXTerminator](https://www.rc-astro.com/noisexterminator-2-ai3-user-manual-pixinsight/) after deconvolution; and the [GHS authors' process documentation](https://www.ghsastro.co.uk/doc/tools/GeneralizedHyperbolicStretch/GeneralizedHyperbolicStretch.html) for controlled stretch passes. The source guides supply the per-target settings and mask/branch details. No fixed settings guarantee the best result for every dataset, so inspect each stage before marking it done.

To refresh the embedded guide text after editing the four source documents, run `python3 workflow_navigator/generate_guide_data.py ~/Desktop/pi_processing/workflows`, then rebuild the repository. Run `node tests/workflow_navigator.cjs` to check filename classification, workflow selection, and checklist synchronization.

## Adaptive Faint Emission

Activate an RGB image and run `Script > Sam's Scripts > Adaptive Faint Emission`.
The compact GUI offers Auto, nebula/remnant, galaxy, broadband/reflection, Veil style, Exact Guide, and Custom presets. It includes downscaled before/after preview, tone/color sliders, analyze, mask, and full-resolution enhance operations.
See [usage and limits](adaptive_faint_emission/README.md).
