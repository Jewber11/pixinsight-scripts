# Personal PixInsight scripts

`build-pixinsight-repository.sh` packages the `.js` scripts and their `.jsh` includes.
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

Run `Script > Sam's Scripts > Workflow Navigator`. It scans open PixInsight images on launch. Select a project folder to also scan stacked or integrated XISF/FITS/TIFF masters. The folder is remembered and rescanned next time. Choose a target when multiple are found. Click a flowchart card to read its guidance, or use either checkbox to record completion. Progress is saved per target and workflow in PixInsight settings.

With **Identify with SIMBAD** enabled, the script reads a saved astrometric solution from one stack for the selected target. It prefers stacks already open and can read saved stacks from the selected folder. It sends the field coordinates and available object identifiers to [SIMBAD](https://simbad.cfa.harvard.edu/simbad/) and displays the match and its catalog type. The automatic workflow uses a confident catalog class together with the detected channels. Unsolved, unmatched, ambiguous, and offline fields fall back to filenames and channels.

Use **Workflow** to select Galaxy, IFN / Dust / Reflection, SHO, HOO, or Broadband / OSC directly. The choice is saved for the target. Select **Auto (recommended)** to restore automatic selection. Use **Object** to correct the object class while keeping automatic workflow selection. A manually selected guide shows a **Confirm workflow inputs** stage when its required channels are missing.

The bundled guide text comes from the four Markdown workflows in `~/Desktop/pi_processing/workflows` and covers galaxy LRGB/Ha, SHO, HOO/SNR, and IFN/dust/reflection. RGB, OSC, HaRGB, HaOIIIRGB, and OSC plus dual-band stacks use a broadband or emission adaptation.

LRGB starts with RGB and stretches RGB and L on separate branches. For broadband plus narrowband, the guide walks through linear continuum subtraction for each emission filter, a separate stretch for each line map, and a masked PixelMath blend into stretched RGB. When there is an L master, apply it to that RGB afterward using ChannelCombination in CIE L*a*b* mode with only L* enabled.

Use **New custom** to create a flowchart and checklist. Give it a name, then add, remove, or reorder stages and enter their instructions. Use **Edit custom** to revise the selected template. **Export JSON** saves a shareable template file and **Import JSON** adds a copy to your local workflow library. Checkmarks are saved per target and template. Custom workflows can also be opened without any stacks loaded.

The target dropdown shows the target name with its channel combination. The line below it lists the detected channels and stack count. Use **Files** to see the original filenames. Recommended names include a target, channel, and stack marker, such as `M31_Ha_masterLight.xisf`. For files directly in the selected folder, a target and channel are sufficient.

Workflow sequencing was cross-checked against the tool authors' current guidance: [BlurXTerminator](https://www.rc-astro.com/blurxterminator-technical-manual/) on linear data before denoising, with Correct Only before SPCC for broadband color; [StarXTerminator](https://www.rc-astro.com/starxterminator-usage-notes/) before GHS and with Unscreen off for linear star extraction; [NoiseXTerminator](https://www.rc-astro.com/noisexterminator-2-ai3-user-manual-pixinsight/) after deconvolution; and the [GHS authors' process documentation](https://www.ghsastro.co.uk/doc/tools/GeneralizedHyperbolicStretch/GeneralizedHyperbolicStretch.html) for controlled stretch passes. The source guides supply the per-target settings and mask/branch details. No fixed settings guarantee the best result for every dataset, so inspect each stage before marking it done.

To refresh the embedded guide text after editing the four source documents, run `python3 workflow_navigator/generate_guide_data.py ~/Desktop/pi_processing/workflows`, then rebuild the repository. Run `node tests/workflow_navigator.cjs` to check filename classification and workflow selection.

## Adaptive Faint Emission

Activate an RGB image and run `Script > Sam's Scripts > Adaptive Faint Emission`.
The compact GUI offers Auto, nebula/remnant, galaxy, broadband/reflection, Veil style, Exact Guide, and Custom presets. It includes downscaled before/after preview, tone/color sliders, analyze, mask, and full-resolution enhance operations.
See [usage and limits](adaptive_faint_emission/README.md).
