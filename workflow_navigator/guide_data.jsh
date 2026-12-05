/* Embedded from the four workflow guides in ~/Desktop/pi_processing/workflows. */
var WN_GUIDES = {
  "galaxy": [
    {
      "id": "galaxy-1",
      "title": "Prepare the masters",
      "detail": "Required masters:\n\n- L\n- R\n- G\n- B\n\nOptional:\n\n- H\u03b1\n\nKeep everything linear.\n\nWork in 32-bit floating-point XISF.\n\nUse the same crop for every channel."
    },
    {
      "id": "galaxy-2",
      "title": "Inspect the masters",
      "detail": "Open L, R, G, B, and H\u03b1 with STF.\n\nInspect:\n\n- registration edges;\n- residual gradients;\n- halos;\n- clipped stars;\n- walking noise;\n- integration artifacts;\n- satellite residuals;\n- flat-field problems;\n- channel-dependent focus differences.\n\nDo not continue until the masters are trustworthy."
    },
    {
      "id": "galaxy-3",
      "title": "Crop identically",
      "detail": "Use `DynamicCrop`.\n\nCreate the crop process from one master and apply it to every master.\n\nSave:\n\n- `L_crop`\n- `R_crop`\n- `G_crop`\n- `B_crop`\n- `Ha_crop` if available"
    },
    {
      "id": "galaxy-4",
      "title": "Build RGB",
      "detail": "Use `ChannelCombination`:\n\n- R = R\n- G = G\n- B = B\n\nName the result:\n\n`RGB_linear`\n\nDo not add luminance yet."
    },
    {
      "id": "galaxy-5",
      "title": "Solve and flux-calibrate if using MGC",
      "detail": "For the RGB image:\n\n1. `ImageSolver`\n2. `SpectrophotometricFluxCalibration`\n3. `MultiscaleGradientCorrection`\n\nIf MGC is not suitable, use `GradientCorrection` or DBE instead."
    },
    {
      "id": "galaxy-6",
      "title": "MultiscaleGradientCorrection starting setup",
      "detail": "Recommended starting values:\n\n- Gradient scale: `512\u20131024 px`\n- Structure separation: `3`\n- Model smoothness: `1\u20132`\n\nUse 512 when:\n\n- the field has a relatively compact galaxy;\n- strong broad gradients remain;\n- the target occupies a minority of the frame.\n\nMove toward 1024\u20132048 when:\n\n- the galaxy halo is very extended;\n- tidal streams are present;\n- faint cirrus surrounds the galaxy;\n- the gradient model appears to follow the galaxy.\n\nAlways inspect the generated model.\n\nIf the model contains:\n\n- spiral arms;\n- galaxy halo;\n- tidal tails;\n- IFN;\n\nthe correction is too aggressive."
    },
    {
      "id": "galaxy-7",
      "title": "Correct L separately",
      "detail": "Apply appropriate gradient correction to L.\n\nFor ordinary galaxy fields:\n\n- MGC scale: `512\u20131024`\n- Structure separation: `3`\n- Smoothness: `1\u20132`\n\nIf L contains significant IFN, become much more conservative.\n\nSave:\n\n- `RGB_grad`\n- `L_grad`"
    },
    {
      "id": "galaxy-8",
      "title": "Preliminary BXT Correct Only on RGB",
      "detail": "Run `BlurXTerminator` on `RGB_grad`.\n\nUse:\n\n- Correct Only: ON\n- Automatic PSF: ON unless star distribution is poor\n\nDo not sharpen yet.\n\nThis pass is intended to improve stellar PSF behavior before SPCC.\n\nName:\n\n`RGB_corrected`"
    },
    {
      "id": "galaxy-9",
      "title": "SPCC",
      "detail": "Run `SpectrophotometricColorCalibration` on `RGB_corrected`.\n\nUse:\n\n- correct camera QE curve if available;\n- correct R/G/B filter response data if available;\n- Gaia spectrophotometric catalog;\n- valid astrometric solution.\n\nDo not perform subjective color grading yet.\n\nSave:\n\n`RGB_SPCC`"
    },
    {
      "id": "galaxy-10",
      "title": "Main BXT on RGB",
      "detail": "Run BXT on `RGB_SPCC`.\n\nStarting values:\n\n- Sharpen Stars: `0.30\u20130.50`\n- Start: `0.40`\n- Sharpen Nonstellar: `0.40\u20130.65`\n- Start: `0.50`\n- Automatic PSF: ON\n\nFor excellent high-SNR data, nonstellar sharpening can sometimes reach:\n\n`0.60\u20130.70`\n\nDo not increase merely because the preview looks impressive.\n\nWatch for:\n\n- dark rings;\n- edge doubling;\n- repeated texture;\n- unnaturally hard dust lanes;\n- tiny galaxies becoming point-like;\n- oversharpened HII knots.\n\nBack off at the first sign of artifacts."
    },
    {
      "id": "galaxy-11",
      "title": "Main BXT on luminance",
      "detail": "Run BXT on `L_grad`.\n\nStarting values:\n\n- Sharpen Stars: `0.30\u20130.45`\n- Sharpen Nonstellar: `0.45\u20130.65`\n- Start around: `0.50\u20130.55`\n\nL often tolerates slightly stronger structural recovery than RGB.\n\nIf FWHM is large and stars are significantly oversampled, consider resampling/downsampling before BXT rather than trying to force extreme recovery.\n\nSave:\n\n- `RGB_BXT`\n- `L_BXT`"
    },
    {
      "id": "galaxy-12",
      "title": "Linear star extraction",
      "detail": "If you want independent star control, run SXT on both the RGB and L branches.\n\nFor RGB:\n\n- Generate star image: ON\n- Unscreen: OFF\n- run on linear image\n\nCreate:\n\n- `RGB_starless`\n- `RGB_stars`\n\nFor L:\n\n- optional;\n- usually unnecessary unless you intend to do a strongly starless luminance branch.\n\nFor most galaxy workflows, the critical stars branch is RGB."
    },
    {
      "id": "galaxy-13",
      "title": "NXT on RGB starless",
      "detail": "Run NXT after BXT.\n\nRecommended starting values:\n\n- HF intensity: `0.75\u20130.88`\n- Start: `0.82`\n- HF color: `0.90\u20131.00`\n- Start: `0.95`\n- LF intensity: `0.35\u20130.60`\n- Start: `0.50`\n- LF color: `0.85\u20131.00`\n- Start: `0.95`\n- HF/LF scale: `4\u20138 px`\n- Start: `5\u20136 px`\n- Iterations: `2\u20133`\n\nDo not destroy faint outer halo texture with excessive LF denoising.\n\nSave:\n\n`RGB_starless_NXT`"
    },
    {
      "id": "galaxy-14",
      "title": "NXT on luminance",
      "detail": "Luminance contains no chromatic noise component.\n\nUse a conservative structural pass.\n\nEquivalent starting philosophy:\n\n- strong high-frequency cleanup;\n- moderate low-frequency cleanup;\n- preserve faint halo and outer arms.\n\nAvoid making the background look plastic.\n\nSave:\n\n`L_NXT`"
    },
    {
      "id": "galaxy-15",
      "title": "First GHS stretch \u2014 RGB starless",
      "detail": "Use Generalized Hyperbolic Stretch.\n\nStart:\n\n- Local intensity `b`: `8\u201310`\n- Stretch factor `ln(D+1)`: `2.5\u20134.5`\n- LP: `0`\n- HP: `1`\n\nSet SP by sampling:\n\n- faint outer spiral arms;\n- faint halo slightly above sky;\n- dim dust or tidal structure.\n\nDo not place SP on empty sky.\n\nGoal:\n\nmove the main transformed histogram peak toward roughly:\n\n`0.18\u20130.22`\n\nSave:\n\n`RGB_GHS1`"
    },
    {
      "id": "galaxy-16",
      "title": "Second GHS stretch \u2014 RGB",
      "detail": "Reset GHS.\n\nStart:\n\n- `b = 3\u20135`\n- stretch factor: `0.7\u20132.0`\n\nPlace SP within the galaxy midtones.\n\nGoal:\n\n- build arm separation;\n- reveal dust color;\n- develop the disk;\n- preserve the nucleus.\n\nDo not finish the image here."
    },
    {
      "id": "galaxy-17",
      "title": "Stretch luminance independently",
      "detail": "Use GHS on `L_NXT`.\n\nFirst pass:\n\n- `b = 8\u201310`\n- SP = faint outer galaxy signal\n- stretch factor = `2.5\u20134.5`\n\nSecond pass:\n\n- `b = 3\u20135`\n- moderate stretch\n\nThe luminance image should reveal:\n\n- arm structure;\n- dust lanes;\n- halo;\n- faint companions;\n- tidal features;\n\nwithout flattening the nucleus."
    },
    {
      "id": "galaxy-18",
      "title": "Build galaxy masks",
      "detail": "Create at least three masks with RangeSelection.\n\n## Core mask\n\nStarting values:\n\n- Lower: `0.55\u20130.75`\n- Upper: `1.0`\n- Smoothness: `6\u201312`\n- moderate fuzziness\n\nPurpose:\n\nprotect nucleus and bright inner bulge.\n\n## Main galaxy mask\n\nStarting values:\n\n- Lower: `0.12\u20130.25`\n- Upper: `0.80\u20131.0`\n- Smoothness: `6\u201312`\n\nPurpose:\n\nlocal contrast on actual galaxy structure.\n\n## Outer-halo mask\n\nStarting values:\n\n- Lower: just above background shoulder\n- Upper: `0.30\u20130.45`\n- Fuzziness: `0.20\u20130.40`\n- Smoothness: `12\u201324`\n\nPurpose:\n\nallow aggressive faint-halo processing without affecting the bright body."
    },
    {
      "id": "galaxy-19",
      "title": "Faint-halo enhancement",
      "detail": "Duplicate the stretched luminance.\n\nCreate:\n\n- `L_base`\n- `L_deep`\n\nOn `L_deep`:\n\n- use another masked GHS pass;\n- `b = 3\u20136`\n- stretch factor = `0.3\u20131.0`\n- SP = faint outer halo/arms\n\nApply through the outer-halo mask.\n\nDo not touch the core."
    },
    {
      "id": "galaxy-20",
      "title": "Blend conservative and deep luminance",
      "detail": "Use PixelMath:\n\n```text\nL_deep*(1-coreMask) + L_base*coreMask\n```\n\nFor softer protection:\n\n```text\nL_deep*(1-0.8*coreMask) + L_base*(0.8*coreMask)\n```\n\nCall the result:\n\n`L_blended`"
    },
    {
      "id": "galaxy-21",
      "title": "HDRMT for bright galaxy cores",
      "detail": "Use only if the core needs genuine dynamic-range compression.\n\nStart:\n\n- Number of layers: `6`\n- Try: `5\u20138`\n- Iterations: `1`\n\nApply through the core mask.\n\nGood targets:\n\n- M31;\n- M81;\n- M104;\n- M51 cores;\n- bright ellipticals.\n\nIf you can clearly see the HDR effect as an effect, reduce it."
    },
    {
      "id": "galaxy-22",
      "title": "Large-scale LHE",
      "detail": "Apply to starless luminance or starless RGB through the main galaxy mask.\n\nStart:\n\n- Kernel radius: `128\u2013256 px`\n- Contrast limit: `1.5\u20132.5`\n- Amount: `0.15\u20130.30`\n\nPurpose:\n\n- arm separation;\n- broad dust structure;\n- disk dimensionality."
    },
    {
      "id": "galaxy-23",
      "title": "Small-scale LHE",
      "detail": "Apply through a high-confidence galaxy structure mask.\n\nStart:\n\n- Kernel: `32\u201364 px`\n- Amount: `0.10\u20130.25`\n\nPurpose:\n\n- dust lanes;\n- HII complexes;\n- arm texture.\n\nBack off if:\n\n- dark troughs appear;\n- halos form around dust lanes;\n- the galaxy looks embossed."
    },
    {
      "id": "galaxy-24",
      "title": "LRGB combination",
      "detail": "Use `LRGBCombination`.\n\nDo not automatically apply 100% L.\n\nStart with a moderate luminance contribution and inspect saturation.\n\nGoal:\n\n- preserve RGB color;\n- inject high-SNR L structure;\n- avoid gray/desaturated arms.\n\nIf the result becomes too gray:\n\n- reduce luminance strength;\n- increase chrominance contribution;\n- resaturate only slightly afterward."
    },
    {
      "id": "galaxy-25",
      "title": "Optional H\u03b1 continuum subtraction",
      "detail": "Do not inject raw H\u03b1 directly into red.\n\nPreferred method:\n\n- Seti Astro `Automatic Continuum Subtraction`\n\nor construct a scaled subtraction manually.\n\nConceptual PixelMath:\n\n```text\nHa_emission = max(Ha - k*R, 0)\n```\n\nAdjust `k` until ordinary continuum stars largely disappear while true HII regions remain."
    },
    {
      "id": "galaxy-26",
      "title": "Add H\u03b1 to red",
      "detail": "Start:\n\n```text\nR_new = R + a*Ha_emission\n```\n\nUse:\n\n- `a = 0.15\u20130.35` initially\n- useful range: `0.10\u20130.50`\n\nApply through a galaxy mask so the sky background is not globally reddened.\n\nIf desired, add a much smaller amount to luminance.\n\nKeep Ha injection subtle enough that the broadband galaxy still looks broadband."
    },
    {
      "id": "galaxy-27",
      "title": "RGB star stretch",
      "detail": "Stretch `RGB_stars` separately.\n\nPreferred options:\n\n- Seti Astro Star Stretch;\n- gentle GHS;\n- controlled HistogramTransformation.\n\nGoals:\n\n- preserve star color;\n- avoid giant stars;\n- avoid white clipped cores.\n\nDo not stretch stars as aggressively as the galaxy."
    },
    {
      "id": "galaxy-28",
      "title": "Recombine stars",
      "detail": "Use screen blending:\n\n```text\n1 - (1 - starless)*(1 - stars)\n```\n\nIf stars dominate:\n\n```text\n1 - (1 - starless)*(1 - k*stars)\n```\n\nGalaxy starting range:\n\n`k = 0.85\u20131.00`\n\nStart:\n\n`k = 0.95`"
    },
    {
      "id": "galaxy-29",
      "title": "Final color work",
      "detail": "Use CurvesTransformation conservatively.\n\nPossible adjustments:\n\n- mild saturation increase;\n- slight chroma contrast;\n- very small background neutralization if required;\n- maintain SPCC-derived broadband balance.\n\nDo not force all galaxies toward the same color palette."
    },
    {
      "id": "galaxy-30",
      "title": "Optional nonlinear NXT polish",
      "detail": "Only if stretching reveals residual noise.\n\nUse a much weaker second pass.\n\nTypical equivalent strength:\n\n- HF intensity: `0.20\u20130.40`\n- HF color: `0.30\u20130.60`\n- LF intensity: `0\u20130.15`\n- LF color: `0.20\u20130.40`\n\nAvoid additional strong LF smoothing."
    },
    {
      "id": "galaxy-31",
      "title": "Final background placement",
      "detail": "Use GHS or HistogramTransformation.\n\nDo not clip faint halo signal.\n\nLeave a small separation between the histogram tail and zero.\n\nFor galaxy fields containing faint cirrus:\n\ndo not make the sky pitch black."
    },
    {
      "id": "galaxy-32",
      "title": "Final QC",
      "detail": "Inspect at:\n\n- 25%\n- 50%\n- 100%\n- 200%\n\nCheck for:\n\n- BXT rings;\n- SXT residuals;\n- over-sharpened HII regions;\n- desaturated galaxy arms;\n- excessive H\u03b1;\n- clipped nucleus;\n- artificial black sky;\n- crunchy LHE;\n- color blotches.\n\nIf faint structure disappears when you compare to the deep branch, revisit the blend rather than applying more sharpening."
    }
  ],
  "sho": [
    {
      "id": "sho-1",
      "title": "Prepare the masters",
      "detail": "Required:\n\n- SII\n- H\u03b1\n- OIII\n\nOptional:\n\n- R\n- G\n- B for natural-color stars\n\nKeep all masters linear.\n\nUse 32-bit floating-point XISF."
    },
    {
      "id": "sho-2",
      "title": "Inspect each narrowband master",
      "detail": "Use STF.\n\nInspect SII, H\u03b1, and OIII independently.\n\nRecord:\n\n- which channel is strongest;\n- which is weakest;\n- channel-specific gradients;\n- seeing/focus differences;\n- halo differences;\n- low-SNR areas;\n- any channel with obvious broad reflection artifacts.\n\nDo not assume equal processing strength.\n\nIn many datasets:\n\n- H\u03b1 strongest;\n- OIII intermediate;\n- SII weakest."
    },
    {
      "id": "sho-3",
      "title": "Crop identically",
      "detail": "Use the same DynamicCrop instance for:\n\n- SII\n- H\u03b1\n- OIII\n- RGB stars if available"
    },
    {
      "id": "sho-4",
      "title": "Gradient correction per narrowband channel",
      "detail": "Narrowband channels often need separate correction because each contains different real astrophysical structure.\n\nPreferred sequence when using MGC:\n\n1. ImageSolver\n2. SPFC\n3. MGC\n\nStarting values:\n\n- Gradient scale: `1024`\n- Structure separation: `3`\n- Smoothness: `1.5\u20133`\n\nFor huge nebulae:\n\n- scale: `1024\u20132048`\n- separation: `3\u20134`\n- smoothness: `2\u20134`\n\nIf the model contains nebular emission, increase scale or abandon the correction.\n\nSave:\n\n- `SII_grad`\n- `Ha_grad`\n- `OIII_grad`"
    },
    {
      "id": "sho-5",
      "title": "Build a simple physical SHO combination before BXT",
      "detail": "Use ChannelCombination or PixelMath:\n\n```text\nR = SII\nG = Ha\nB = OIII\n```\n\nDo not aggressively rebalance or remix the channels yet.\n\nName:\n\n`SHO_linear`\n\nThe goal at this stage is to preserve roughly one physical filter per color channel for BXT."
    },
    {
      "id": "sho-6",
      "title": "BXT on SHO linear",
      "detail": "Start:\n\n- Sharpen Stars: `0.25\u20130.45`\n- Start: `0.35`\n- Sharpen Nonstellar: `0.25\u20130.50`\n- Start: `0.35\u20130.40`\n- Automatic PSF: ON\n\nFor compact planetary nebulae or extremely high-SNR fine structure:\n\n- Nonstellar can sometimes reach `0.50\u20130.60`\n\nFor giant diffuse nebulae:\n\n- stay closer to `0.20\u20130.35`\n\nWatch for:\n\n- hard filament edges;\n- dark stellar rings;\n- false threadlike texture;\n- OIII noise sharpening;\n- weak SII appearing artificially detailed.\n\nSave:\n\n`SHO_BXT`"
    },
    {
      "id": "sho-7",
      "title": "SXT while still linear",
      "detail": "Run StarXTerminator:\n\n- Generate star image: ON\n- Unscreen: OFF\n\nCreate:\n\n- `SHO_starless_linear`\n- `SHO_stars_linear`\n\nIf natural RGB stars are available, you can later discard or largely ignore the SHO star layer."
    },
    {
      "id": "sho-8",
      "title": "NXT on combined SHO starless",
      "detail": "Recommended starting values:\n\n- HF intensity: `0.80\u20130.92`\n- Start: `0.88`\n- HF color: `0.95\u20131.00`\n- Start: `0.98`\n- LF intensity: `0.45\u20130.70`\n- Start: `0.60`\n- LF color: `0.90\u20131.00`\n- Start: `1.00`\n- HF/LF scale: `5\u201310 px`\n- Start: `6\u20138 px`\n- Iterations: `2\u20133`\n\nBecause SII and OIII are often noisier than H\u03b1, combined-color NXT lets the model see the cross-channel differences rather than treating each weak channel in isolation.\n\nSave:\n\n`SHO_NXT`"
    },
    {
      "id": "sho-9",
      "title": "First GHS stretch",
      "detail": "Use Generalized Hyperbolic Stretch.\n\nStart:\n\n- `b = 8\u201311`\n- Stretch factor `ln(D+1) = 2.5\u20134.5`\n- LP = 0\n- HP = 1\n\nSet SP by sampling faint real nebulosity.\n\nGoal:\n\nmove the principal histogram peak toward:\n\n`0.20\u20130.25`\n\nDo not try to finish the image in this pass."
    },
    {
      "id": "sho-10",
      "title": "Second GHS stretch",
      "detail": "Reset GHS.\n\nStart:\n\n- `b = 3\u20135`\n- Stretch factor: `0.7\u20132.0`\n\nPlace SP in the nebular midtones.\n\nGoal:\n\n- build body of the nebula;\n- reveal color separation;\n- retain highlight headroom."
    },
    {
      "id": "sho-11",
      "title": "Build bright-nebula protection mask",
      "detail": "Use RangeSelection.\n\nStarting values:\n\n- Lower: `0.45\u20130.65`\n- Upper: `1.0`\n- Fuzziness: `0.10\u20130.30`\n- Smoothness: `8\u201316`\n\nPurpose:\n\nprotect:\n\n- bright H\u03b1 ridges;\n- bright OIII fronts;\n- dense cores;\n- luminous pillars."
    },
    {
      "id": "sho-12",
      "title": "Build faint-emission mask",
      "detail": "Use RangeSelection on a partially stretched clone.\n\nStart:\n\n- Lower: `0.05\u20130.15`\n- Upper: `0.40\u20130.60`\n- Fuzziness: `0.15\u20130.35`\n- Smoothness: `10\u201320`\n\nThe lower threshold must sit just above the noisy background shoulder.\n\nIf the mask looks speckled, it is selecting noise.\n\nBlur/smooth until the mask follows coherent structures."
    },
    {
      "id": "sho-13",
      "title": "Third GHS pass \u2014 faint emission",
      "detail": "Apply through the faint-emission mask while protecting bright structures.\n\nStart:\n\n- `b = 3\u20137`\n- Stretch factor: `0.3\u20131.2`\n- SP = remaining faint emission\n\nThis is the main faint-signal extraction pass.\n\nDo not move the black point."
    },
    {
      "id": "sho-14",
      "title": "Optional deep branch",
      "detail": "Duplicate:\n\n- `SHO_base`\n- `SHO_deep`\n\nOn `SHO_deep`:\n\n- apply another faint-signal GHS pass;\n- modestly increase low/midtone contrast;\n- leave bright regions protected.\n\nThen blend with PixelMath:\n\n```text\nSHO_deep*(1-brightMask) + SHO_base*brightMask\n```\n\nThis lets you push faint outer emission much harder without blowing out bright structures."
    },
    {
      "id": "sho-15",
      "title": "HDRMT",
      "detail": "Use only if the nebula contains a genuinely over-dominant bright core.\n\nExamples:\n\n- M42-like cores;\n- compact bright PN;\n- extremely dense central emission.\n\nStart:\n\n- Layers: `6\u20138`\n- Iterations: `1`\n\nFor small compact PN:\n\n- `4\u20136 layers`\n\nAlways apply through a bright-region mask.\n\nFor ordinary diffuse nebulae:\n\nskip HDRMT."
    },
    {
      "id": "sho-16",
      "title": "Large-scale LHE",
      "detail": "Use on starless data through a nebula mask.\n\nStart:\n\n- Kernel: `128\u2013256 px`\n- Contrast limit: `1.5\u20132.5`\n- Amount: `0.20\u20130.35`\n\nPurpose:\n\n- separate overlapping cloud structures;\n- strengthen broad emission geometry;\n- improve dimensionality."
    },
    {
      "id": "sho-17",
      "title": "Small-scale LHE",
      "detail": "Start:\n\n- Kernel: `32\u201396 px`\n- Amount: `0.15\u20130.30`\n\nUse only on high-confidence signal.\n\nStop if:\n\n- filaments get dark borders;\n- texture becomes crunchy;\n- noise becomes fibrous."
    },
    {
      "id": "sho-18",
      "title": "Palette refinement after BXT",
      "detail": "Now you can remix channels more freely.\n\nBaseline SHO:\n\n```text\nR = SII\nG = Ha\nB = OIII\n```\n\nMild warmer blend:\n\n```text\nR = 0.80*SII + 0.20*Ha\nG = 0.80*Ha + 0.20*OIII\nB = OIII\n```\n\nAlternative blends may be explored with Perfect Palette Picker.\n\nThe mapping is artistic, not photometric.\n\nDo not create apparent structure in a weak channel by excessive normalization."
    },
    {
      "id": "sho-19",
      "title": "Selective SII enhancement",
      "detail": "If SII is weak but real:\n\n1. create a smoothed SII confidence mask;\n2. limit SII color boost to regions where SII signal is coherent;\n3. avoid increasing SII in empty background.\n\nDo not globally force SII to match H\u03b1."
    },
    {
      "id": "sho-20",
      "title": "Selective OIII enhancement",
      "detail": "Use the same strategy.\n\nBuild an OIII confidence mask from the OIII master.\n\nOnly allow strong cyan/blue enhancement where:\n\n- OIII is spatially coherent;\n- structure can be seen under STF in the original master.\n\nIf cyan appears only after aggressive processing and cannot be traced back to the OIII data, reduce it."
    },
    {
      "id": "sho-21",
      "title": "Color cleanup",
      "detail": "Use CurvesTransformation.\n\nPossible goals:\n\n- reduce overwhelming green;\n- separate gold/cyan;\n- increase saturation selectively;\n- protect low-SNR background.\n\nDo not use SCNR automatically.\n\nGreen in SHO is not inherently an error."
    },
    {
      "id": "sho-22",
      "title": "Natural RGB stars",
      "detail": "If RGB data are available, process a separate RGB star branch.\n\nRecommended:\n\n1. RGB ChannelCombination\n2. gradient correction\n3. BXT Correct Only\n4. SPCC\n5. BXT\n6. SXT\n7. keep the RGB stars image\n8. stretch RGB stars separately\n\nUse RGB stars for the final image."
    },
    {
      "id": "sho-23",
      "title": "No RGB stars available",
      "detail": "If only narrowband is available:\n\n- use the SHO stars;\n- or try Seti Astro NB to RGB Star Combination;\n- then Star Stretch.\n\nAim for restrained, believable star color rather than strongly saturated false-color stars."
    },
    {
      "id": "sho-24",
      "title": "Star stretch",
      "detail": "Do not use the same stretch as the nebula.\n\nUse:\n\n- Seti Astro Star Stretch;\n- or mild GHS / HT.\n\nGoals:\n\n- retain star color;\n- avoid giant white stars;\n- preserve brightness hierarchy."
    },
    {
      "id": "sho-25",
      "title": "Star recombination",
      "detail": "Use screen blend:\n\n```text\n1 - (1 - starless)*(1 - stars)\n```\n\nIf stars dominate:\n\n```text\n1 - (1 - starless)*(1 - k*stars)\n```\n\nSHO starting range:\n\n`k = 0.70\u20130.90`\n\nStart:\n\n`k = 0.80`"
    },
    {
      "id": "sho-26",
      "title": "Optional second NXT pass",
      "detail": "Only if strong nonlinear stretching reveals residual noise.\n\nTypical weak second pass:\n\n- HF intensity: `0.25\u20130.45`\n- HF color: `0.40\u20130.70`\n- LF intensity: `0\u20130.20`\n- LF color: `0.20\u20130.50`\n\nDo not perform another strong low-frequency pass."
    },
    {
      "id": "sho-27",
      "title": "Background placement",
      "detail": "Use GHS or HistogramTransformation at the end.\n\nDo not clip faint outer emission.\n\nLeave room between the histogram tail and zero.\n\nNarrowband backgrounds can be dark, but they should not be crushed."
    },
    {
      "id": "sho-28",
      "title": "Final QC",
      "detail": "At 100\u2013200% inspect:\n\n- BXT ringing;\n- false tiny filament texture;\n- SXT holes;\n- OIII/SII color blotches;\n- oversmoothed background;\n- LHE crunch;\n- hard masks;\n- clipped bright emission.\n\nAt 25\u201350% inspect:\n\n- palette balance;\n- nebular dimensionality;\n- star dominance;\n- faint-emission visibility."
    }
  ],
  "hoo": [
    {
      "id": "hoo-1",
      "title": "Prepare the masters",
      "detail": "Required:\n\n- H\u03b1\n- OIII\n\nOptional:\n\n- SII\n- R/G/B for stars\n\nUse linear 32-bit floating-point XISF."
    },
    {
      "id": "hoo-2",
      "title": "Inspect H\u03b1 and OIII separately",
      "detail": "Use STF.\n\nRecord:\n\n- H\u03b1 signal strength;\n- OIII signal strength;\n- where OIII is genuinely coherent;\n- relative seeing;\n- channel-specific halos;\n- gradients;\n- residual background structures.\n\nIn many SNR datasets, OIII is much weaker than H\u03b1.\n\nDo not attempt to make the OIII master look equally strong before combination."
    },
    {
      "id": "hoo-3",
      "title": "Crop identically",
      "detail": "Use DynamicCrop on all masters."
    },
    {
      "id": "hoo-4",
      "title": "Gradient correction",
      "detail": "Because SNR shells can cover enormous portions of the field, use conservative settings.\n\nFor each narrowband master:\n\nPreferred MGC starting values:\n\n- Gradient scale: `1024\u20132048`\n- Structure separation: `3\u20134`\n- Smoothness: `2\u20134`\n\nIf the SNR spans most of the frame, start at 2048.\n\nIf the gradient model contains:\n\n- arcs;\n- shells;\n- long filaments;\n- broad shock structure;\n\ndo not subtract it.\n\nUse a larger scale or skip the correction."
    },
    {
      "id": "hoo-5",
      "title": "Build initial HOO",
      "detail": "Use:\n\n```text\nR = Ha\nG = OIII\nB = OIII\n```\n\nFor a slightly softer cyan transition:\n\n```text\nR = Ha\nG = 0.15*Ha + 0.85*OIII\nB = OIII\n```\n\nFor BXT, keep pre-deconvolution mixing relatively simple.\n\nName:\n\n`HOO_linear`"
    },
    {
      "id": "hoo-6",
      "title": "BXT",
      "detail": "Starting values:\n\n- Sharpen Stars: `0.20\u20130.40`\n- Start: `0.30`\n- Sharpen Nonstellar: `0.30\u20130.55`\n- Start: `0.40`\n- Automatic PSF: ON\n\nHigh-SNR Veil-like filaments can sometimes tolerate more.\n\nWeak OIII should not.\n\nWatch for:\n\n- threadlike invented-looking texture;\n- dark edges along bright shocks;\n- star rings;\n- sharpened noise.\n\nSave:\n\n`HOO_BXT`"
    },
    {
      "id": "hoo-7",
      "title": "SXT",
      "detail": "Run on the linear BXT result.\n\nUse:\n\n- Generate star image: ON\n- Unscreen: OFF\n\nCreate:\n\n- `HOO_starless_linear`\n- `HOO_stars_linear`\n\nFor aggressive SNR processing, starless workflow is strongly recommended."
    },
    {
      "id": "hoo-8",
      "title": "NXT",
      "detail": "Starting values:\n\n- HF intensity: `0.82\u20130.94`\n- Start: `0.88`\n- HF color: `0.95\u20131.00`\n- Start: `0.98`\n- LF intensity: `0.35\u20130.60`\n- Start: `0.45\u20130.50`\n- LF color: `0.90\u20131.00`\n- Start: `0.95`\n- HF/LF scale: `5\u201312 px`\n- Start: `7\u201310 px`\n- Iterations: `2\u20134`\n- Start: `3`\n\nDo not overdo LF intensity reduction.\n\nBroad faint shells may occupy the same scales."
    },
    {
      "id": "hoo-9",
      "title": "Build an OIII confidence image",
      "detail": "Create a stretched clone of the OIII master solely for mask construction.\n\nUse GHS or STF-to-HT clone.\n\nGoal:\n\nmake genuine OIII structure visible without caring about presentation quality.\n\nUse RangeSelection to isolate coherent OIII.\n\nStarting values on the nonlinear clone:\n\n- Lower: just above background shoulder\n- Upper: `0.30\u20130.50`\n- Fuzziness: `0.20\u20130.40`\n- Smoothness: `12\u201324`\n\nCall:\n\n`OIII_confidence_mask`\n\nThis mask is critical for safe cyan enhancement."
    },
    {
      "id": "hoo-10",
      "title": "First GHS stretch",
      "detail": "On `HOO_starless_linear` after NXT:\n\nStart:\n\n- `b = 9\u201312`\n- Stretch factor: `2.5\u20134.5`\n- LP = 0\n- HP = 1\n\nSet SP by sampling a faint shell or filament.\n\nGoal:\n\nprincipal histogram peak around:\n\n`0.20\u20130.25`\n\nThis pass should make the weak SNR structure visible but still leave the image somewhat flat."
    },
    {
      "id": "hoo-11",
      "title": "Second GHS stretch",
      "detail": "Reset.\n\nStart:\n\n- `b = 4\u20136`\n- Stretch factor: `0.7\u20131.8`\n\nPlace SP in medium-faint filament structure.\n\nGoal:\n\nbuild:\n\n- shell visibility;\n- filament contrast;\n- color separation."
    },
    {
      "id": "hoo-12",
      "title": "Bright-filament protection mask",
      "detail": "RangeSelection:\n\n- Lower: `0.35\u20130.55`\n- Upper: `1.0`\n- Fuzziness: `0.15\u20130.30`\n- Smoothness: `8\u201316`\n\nThe mask should select:\n\n- bright shocks;\n- dense filament complexes;\n- luminous knots."
    },
    {
      "id": "hoo-13",
      "title": "Faint-shell mask",
      "detail": "RangeSelection on the stretched image:\n\n- Lower: just above background\n- Upper: `0.30\u20130.45`\n- Fuzziness: `0.20\u20130.40`\n- Smoothness: `12\u201324`\n\nThe mask should select coherent diffuse SNR signal rather than individual noisy pixels."
    },
    {
      "id": "hoo-14",
      "title": "Base/deep branch split",
      "detail": "Create:\n\n- `SNR_base`\n- `SNR_deep`\n\nLeave `SNR_base` relatively conservative.\n\nProcess `SNR_deep` aggressively.\n\nThis branch architecture is the central technique for this workflow."
    },
    {
      "id": "hoo-15",
      "title": "Deep GHS push",
      "detail": "On `SNR_deep` through the faint-shell mask:\n\nStart:\n\n- `b = 4\u20138`\n- Stretch factor: `0.4\u20131.3`\n- SP = weak shell intensity\n\nProtect bright filaments.\n\nRepeat a second smaller pass if needed.\n\nDo not clip the background."
    },
    {
      "id": "hoo-16",
      "title": "Optional second OIII-specific push",
      "detail": "If oxygen remains weak:\n\n1. use `OIII_confidence_mask`;\n2. increase blue/cyan only under the mask;\n3. use Curves or PixelMath;\n4. keep empty sky protected.\n\nDo not globally increase blue saturation."
    },
    {
      "id": "hoo-17",
      "title": "Blend deep and base branches",
      "detail": "Use:\n\n```text\nSNR_deep*(1-brightMask) + SNR_base*brightMask\n```\n\nFor softer bright protection:\n\n```text\nSNR_deep*(1-0.8*brightMask) + SNR_base*(0.8*brightMask)\n```\n\nThis preserves clean bright filaments while keeping the faint-shell enhancement."
    },
    {
      "id": "hoo-18",
      "title": "Large-scale LHE",
      "detail": "Use on the blended starless result through the SNR signal mask.\n\nStart:\n\n- Kernel: `128\u2013384 px`\n- Contrast limit: `1.5\u20132.5`\n- Amount: `0.20\u20130.40`\n\nPurpose:\n\n- separate overlapping shells;\n- reveal broad shock geometry;\n- increase low-contrast structure."
    },
    {
      "id": "hoo-19",
      "title": "Small-scale LHE",
      "detail": "Use only where SNR supports it.\n\nStart:\n\n- Kernel: `24\u201396 px`\n- Amount: `0.15\u20130.35`\n\nUse a high-confidence filament mask.\n\nStop if:\n\n- filaments get black borders;\n- noise becomes threadlike;\n- fine structure appears everywhere equally."
    },
    {
      "id": "hoo-20",
      "title": "HDRMT",
      "detail": "Usually skip.\n\nSNRs rarely need global HDR compression.\n\nUse only if:\n\n- a bright central knot dominates;\n- one filament complex is radically brighter than the rest.\n\nIf used:\n\n- Layers: `5\u20137`\n- Iterations: `1`\n- apply with a tight bright mask."
    },
    {
      "id": "hoo-21",
      "title": "HOO color refinement",
      "detail": "Baseline:\n\n```text\nR = Ha\nG = OIII\nB = OIII\n```\n\nAlternative:\n\n```text\nR = Ha\nG = 0.15*Ha + 0.85*OIII\nB = OIII\n```\n\nYou can explore H\u03b1 contribution to green:\n\n`0.05\u20130.30`\n\nThis is aesthetic mapping.\n\nPreserve an OIII confidence mask so cyan is only enhanced where OIII is real."
    },
    {
      "id": "hoo-22",
      "title": "Optional SII",
      "detail": "If SII exists:\n\n- process it independently;\n- avoid forcing it to match H\u03b1;\n- add it selectively as a color accent or additional structural channel.\n\nDo not weaken the HOO workflow merely to make SII visually prominent."
    },
    {
      "id": "hoo-23",
      "title": "RGB stars",
      "detail": "If RGB data exist:\n\n1. RGB combine\n2. gradient correction\n3. BXT Correct Only\n4. SPCC\n5. BXT\n6. SXT\n7. keep RGB stars\n8. stretch stars separately\n\nUse the RGB stars in the final SNR image."
    },
    {
      "id": "hoo-24",
      "title": "Star stretch",
      "detail": "Keep star stretch much weaker than nebular stretch.\n\nUse:\n\n- Star Stretch;\n- gentle GHS;\n- or HT.\n\nPreserve:\n\n- star color;\n- star-size hierarchy;\n- bright-star halos where physically real."
    },
    {
      "id": "hoo-25",
      "title": "Star recombination",
      "detail": "Use:\n\n```text\n1 - (1 - starless)*(1 - stars)\n```\n\nReduced stars:\n\n```text\n1 - (1 - starless)*(1 - k*stars)\n```\n\nRecommended SNR range:\n\n`k = 0.65\u20130.85`\n\nStart:\n\n`0.75`"
    },
    {
      "id": "hoo-26",
      "title": "Optional nonlinear NXT",
      "detail": "Only if aggressive stretching reveals obvious noise.\n\nWeak pass:\n\n- HF intensity: `0.25\u20130.45`\n- HF color: `0.40\u20130.70`\n- LF intensity: `0\u20130.15`\n- LF color: `0.20\u20130.50`\n\nBe especially cautious with LF intensity."
    },
    {
      "id": "hoo-27",
      "title": "Background darkening",
      "detail": "Do not set a hard black point.\n\nCreate an SNR signal-protection mask.\n\nMake a slightly darker version of the image.\n\nBlend:\n\n```text\ndark*(1-signalMask) + processed*signalMask\n```\n\nThis darkens actual empty sky while preserving faint SNR structures."
    },
    {
      "id": "hoo-28",
      "title": "Final QC",
      "detail": "At 100\u2013200% look for:\n\n- BXT-generated threads;\n- repeated micro-texture;\n- blue blotches in areas with no OIII;\n- LHE crunch;\n- SXT residuals;\n- bright-filament clipping.\n\nAt 25\u201350% evaluate:\n\n- shell visibility;\n- color balance;\n- star dominance;\n- background contrast.\n\nIf weak OIII can no longer be traced back to the master, reduce its enhancement."
    }
  ],
  "dust": [
    {
      "id": "dust-1",
      "title": "Prepare the masters",
      "detail": "Typically:\n\n- L\n- R\n- G\n- B\n\nOptional:\n\n- additional narrowband data, but broadband dust should remain broadband-driven.\n\nUse 32-bit floating-point XISF.\n\nKeep everything linear."
    },
    {
      "id": "dust-2",
      "title": "Inspect the masters",
      "detail": "Use STF.\n\nLook carefully for:\n\n- cirrus;\n- broad dust;\n- reflection nebulosity;\n- gradients;\n- flat-field problems;\n- color gradients;\n- true empty areas of sky, if any.\n\nA key difficulty:\n\nreal dust and gradients can occupy similar spatial scales.\n\nDo not assume a smooth broad feature is instrumental."
    },
    {
      "id": "dust-3",
      "title": "Crop identically",
      "detail": "Use the same DynamicCrop on all channels."
    },
    {
      "id": "dust-4",
      "title": "Build RGB",
      "detail": "Use ChannelCombination.\n\nKeep L separate.\n\nName:\n\n- `RGB_linear`\n- `L_linear`"
    },
    {
      "id": "dust-5",
      "title": "MGC is preferred when reference coverage is appropriate",
      "detail": "Sequence:\n\n1. ImageSolver\n2. SPFC\n3. MGC\n\nUse conservative values.\n\nStarting MGC settings:\n\n- Gradient scale: `2048`\n- Try: `1024\u20134096`\n- Structure separation: `4`\n- Try: `3\u20135`\n- Smoothness: `3`\n- Try: `2\u20135`\n\nOn a 4000-pixel-wide image, 4096 is intentionally extremely conservative."
    },
    {
      "id": "dust-6",
      "title": "Inspect the MGC model",
      "detail": "This is mandatory.\n\nIf the model resembles:\n\n- wispy cirrus;\n- clouds;\n- diffuse dust;\n- reflection structures;\n\ndo not apply it.\n\nIncrease gradient scale or reject the correction.\n\nIFN processing is often lost at this stage, long before stretching."
    },
    {
      "id": "dust-7",
      "title": "Alternative gradient correction",
      "detail": "If MGC is unsuitable:\n\nTry:\n\n1. GradientCorrection\n2. very conservative DBE\n\nFor DBE:\n\n- use sparse samples;\n- avoid dust;\n- avoid galaxy halos;\n- avoid reflection nebulosity;\n- inspect the background model.\n\nIf the model looks astrophysical, discard it."
    },
    {
      "id": "dust-8",
      "title": "BXT Correct Only on RGB",
      "detail": "Run BXT Correct Only before SPCC.\n\nUse:\n\n- Correct Only: ON\n- Automatic PSF: ON\n\nDo not sharpen yet."
    },
    {
      "id": "dust-9",
      "title": "SPCC",
      "detail": "Perform SPCC on RGB.\n\nPreserve physically reasonable broadband color.\n\nDust and reflection nebulae can have subtle color differences that are easy to destroy with aggressive later balancing.\n\nSave:\n\n`RGB_SPCC`"
    },
    {
      "id": "dust-10",
      "title": "Main BXT \u2014 conservative",
      "detail": "RGB starting values:\n\n- Sharpen Stars: `0.15\u20130.35`\n- Start: `0.20\u20130.25`\n- Sharpen Nonstellar: `0.10\u20130.30`\n- Start: `0.15\u20130.20`\n\nFor L:\n\n- Stars: `0.20\u20130.30`\n- Nonstellar: `0.15\u20130.30`\n\nDo not try to make IFN look detailed through sharpening.\n\nIFN is mostly broad, low-contrast structure.\n\nSave:\n\n- `RGB_BXT`\n- `L_BXT`"
    },
    {
      "id": "dust-11",
      "title": "SXT",
      "detail": "Optional, but useful if stars obscure the dust.\n\nRun while linear:\n\n- Generate stars: ON\n- Unscreen: OFF\n\nCreate:\n\n- `RGB_starless`\n- `RGB_stars`\n\nIf star density is modest, you may decide to keep a normal stars-in workflow."
    },
    {
      "id": "dust-12",
      "title": "NXT \u2014 preserve low-frequency dust",
      "detail": "Recommended starting values:\n\n- HF intensity: `0.65\u20130.82`\n- Start: `0.75`\n- HF color: `0.85\u20130.95`\n- Start: `0.90`\n- LF intensity: `0.10\u20130.35`\n- Start: `0.20\u20130.25`\n- LF color: `0.70\u20130.95`\n- Start: `0.85`\n- HF/LF scale: `6\u201316 px`\n- Start: `8\u201312 px`\n- Iterations: `1\u20133`\n- Start: `2`\n\nThis deliberately leaves more low-frequency luminance variation than the other workflows.\n\nDust occupies those scales."
    },
    {
      "id": "dust-13",
      "title": "NXT scale setup",
      "detail": "To choose HF/LF scale:\n\n1. set LF reduction temporarily to 0;\n2. adjust scale;\n3. look for the largest spatial scale that still clearly behaves like noise;\n4. stop before dust begins entering the HF treatment;\n5. restore only modest LF denoising."
    },
    {
      "id": "dust-14",
      "title": "First GHS stretch",
      "detail": "Use a very gradual initial stretch.\n\nStart:\n\n- `b = 6\u20139`\n- Start around `7\u20138`\n- stretch factor = `2.0\u20134.0`\n- LP = 0\n- HP = 1\n\nSet SP near the transition between:\n\n- sky background;\n- faintest detectable dust.\n\nDo not put SP deep into the dust body.\n\nGoal:\n\nhistogram peak around:\n\n`0.15\u20130.20`\n\nDo not immediately chase a dramatic result."
    },
    {
      "id": "dust-15",
      "title": "Second GHS stretch",
      "detail": "Reset.\n\nStart:\n\n- `b = 2\u20134`\n- stretch factor = `0.5\u20131.5`\n\nPlace SP slightly higher into the faint dust.\n\nGoal:\n\nincrease separation between:\n\n- true sky;\n- low-level dust;\n- brighter reflection structure."
    },
    {
      "id": "dust-16",
      "title": "Third optional GHS pass",
      "detail": "Use only if more faint extraction is required.\n\nApply through a soft dust mask.\n\nStart:\n\n- `b = 2\u20135`\n- stretch factor = `0.2\u20130.8`\n\nUse multiple small passes rather than one large pass."
    },
    {
      "id": "dust-17",
      "title": "Build a soft dust mask",
      "detail": "Use a partially stretched clone.\n\nRangeSelection starting values:\n\n- Lower: just above background\n- Upper: `0.20\u20130.35`\n- Fuzziness: `0.25\u20130.50`\n- Smoothness: `16\u201332`\n\nThe mask should look like:\n\n- broad clouds;\n- smooth structures;\n\nnot speckled noise.\n\nBlur further if needed."
    },
    {
      "id": "dust-18",
      "title": "Build a bright-reflection mask",
      "detail": "For reflection nebulae around bright stars:\n\nRangeSelection:\n\n- Lower: `0.40\u20130.65`\n- Upper: `1.0`\n- Smoothness: `8\u201316`\n\nUse this to protect bright reflection regions while stretching faint dust."
    },
    {
      "id": "dust-19",
      "title": "Faint dust branch",
      "detail": "Create:\n\n- `Dust_base`\n- `Dust_deep`\n\nOn `Dust_deep`:\n\n- use another soft GHS stretch;\n- apply through the dust mask;\n- avoid hard black-point changes.\n\nThe deep branch should reveal more dust but may look too bright globally.\n\nThat is acceptable."
    },
    {
      "id": "dust-20",
      "title": "Blend base and deep",
      "detail": "Use a bright-protection mask if needed.\n\nPixelMath:\n\n```text\nDust_deep*(1-brightMask) + Dust_base*brightMask\n```\n\nIf bright structures are not a problem, use the dust mask itself to control the blend."
    },
    {
      "id": "dust-21",
      "title": "LHE \u2014 very conservative",
      "detail": "IFN does not usually need aggressive local contrast.\n\nStart large:\n\n- Kernel: `256\u2013512 px`\n- Contrast limit: `1.2\u20132.0`\n- Amount: `0.08\u20130.20`\n- Start: `0.10\u20130.15`\n\nApply through the dust mask.\n\nPurpose:\n\nvery gently separate broad overlapping clouds."
    },
    {
      "id": "dust-22",
      "title": "Small-scale LHE",
      "detail": "Usually skip.\n\nIf necessary:\n\n- Kernel: `64\u2013128 px`\n- Amount: `\u22640.10\u20130.15`\n\nOnly apply to high-confidence dust/reflection structure.\n\nIf the IFN starts looking like embossed smoke, undo it."
    },
    {
      "id": "dust-23",
      "title": "HDRMT",
      "detail": "Do not use routinely.\n\nOnly use if the field contains:\n\n- a very bright reflection core;\n- a galaxy nucleus;\n- another true high-dynamic-range feature.\n\nDo not apply HDRMT to the whole IFN field."
    },
    {
      "id": "dust-24",
      "title": "LRGB combination",
      "detail": "If using luminance:\n\ncombine cautiously.\n\nDo not let L wash out:\n\n- brown dust;\n- blue reflection nebulosity;\n- subtle chroma variations.\n\nIf LRGBCombination reduces saturation:\n\nreduce the luminance contribution rather than simply oversaturating afterward."
    },
    {
      "id": "dust-25",
      "title": "Color refinement",
      "detail": "Use CurvesTransformation gently.\n\nPreserve:\n\n- blue reflection nebula;\n- brown/gray dust;\n- subtle red/brown cirrus;\n- star color.\n\nAvoid strong SCNR unless there is a verified unwanted green cast."
    },
    {
      "id": "dust-26",
      "title": "Star processing",
      "detail": "Stretch stars separately if using SXT.\n\nUse:\n\n- Star Stretch;\n- gentle GHS;\n- HT.\n\nKeep stars subordinate to the dust without making them unrealistically tiny."
    },
    {
      "id": "dust-27",
      "title": "Recombine stars",
      "detail": "Use:\n\n```text\n1 - (1 - starless)*(1 - stars)\n```\n\nIf star field is too strong:\n\n```text\n1 - (1 - starless)*(1 - k*stars)\n```\n\nIFN range:\n\n`k = 0.75\u20130.95`\n\nStart:\n\n`0.85`"
    },
    {
      "id": "dust-28",
      "title": "Background darkening without destroying IFN",
      "detail": "Do not simply lower the black point.\n\nCreate:\n\n- `processed`\n- `dark`\n- `IFNmask`\n\nThen blend:\n\n```text\ndark*(1-IFNmask) + processed*IFNmask\n```\n\nThe IFN mask should be heavily smoothed.\n\nThis gives a darker visual sky while preserving real cirrus."
    },
    {
      "id": "dust-29",
      "title": "Optional second NXT pass",
      "detail": "Only if stretching reveals obvious residual noise.\n\nUse very weak settings.\n\nTypical equivalent:\n\n- HF intensity: `0.20\u20130.35`\n- HF color: `0.30\u20130.50`\n- LF intensity: `0\u20130.10`\n- LF color: `0.15\u20130.35`\n\nPrefer zero additional LF intensity reduction."
    },
    {
      "id": "dust-30",
      "title": "Final background placement",
      "detail": "The final background should usually be:\n\n- dark charcoal;\n- not zero-black.\n\nLeave histogram separation from zero.\n\nA perfectly smooth black background is often a sign that real faint dust was lost."
    },
    {
      "id": "dust-31",
      "title": "Final QC",
      "detail": "At 100\u2013200% check:\n\n- mottled NXT artifacts;\n- BXT texture;\n- hard RangeSelection boundaries;\n- LHE embossing;\n- clipped dust;\n- SXT holes.\n\nAt 25\u201350% check:\n\n- whether the dust reads as natural large-scale structure;\n- whether stars overpower the field;\n- whether reflection colors remain subtle.\n\nCompare to the original linear master under STF.\n\nEvery major dust structure in the final image should be traceable back to the data."
    }
  ]
};
