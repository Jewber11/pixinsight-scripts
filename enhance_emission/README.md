# Adaptive Faint Emission 8.1

Run `AdaptiveFaintEmission_v3.js` on a stretched, normalized RGB emission image in PixInsight. The filename stays stable for existing script registrations. Default **Auto** estimates each source's sky, color noise, star-like peaks, and red/cyan structure, then darkens the sky and strengthens faint color already present. Version 8 removes the broad constant-red fill used in version 7. The **Gentle** and **Strong** presets change intensity; **Faint only** disables sky darkening and red-depth stages. An optional grayscale exclusion mask protects chosen pixels exactly.

This is an artistic RGB transformation. Red/cyan masks are proxies for Hα/OIII appearance, not line-flux measurements. Colored sky noise or gradients can resemble emission, so inspect each result. No reference image or target-specific coordinates are loaded at runtime.

## Image statistics

| Statistic measured from each source | Purpose |
| --- | --- |
| Luminance percentiles from low tail through highlights | Faint eligibility, sky fade, red fade, bright protection |
| RGB medians of low-brightness samples in spatial cells | Smooth background model |
| Background-model luminance percentiles | Image-relative sky target and toe |
| 3×3 luminance and opponent-color residuals | Noise estimates and stellar-peak guard |
| Channel spread and red/cyan ratios | Color eligibility and bounded channel gains |
| Lower-envelope plane of coarse red/cyan color | Reject smooth color cast and gradient |
| Red/cyan excess over local modeled sky | Structured emission-like masks |
| Narrow and broad averages of original red/cyan excess | Local detail and coherent support |
| Density of strongly colored samples | Context for faint outskirts |
| Red-excess upper percentile and noise ratio | Faint red gain scale |
| Upper red-channel percentile and per-pixel headroom | Avoid red clipping plateaus |

Up to 120,000 evenly spaced original pixels set global values. Spatial cell and filter radii scale with image size. Fixed dimensionless limits bound the automatic gains. There are no Veil-specific luminance cutoffs or reference-color tables.

## Processing formula

`Y = .2126R + .7152G + .0722B`; `S(x;a,b)` is cubic smoothstep from 0 to 1. Low-luminance samples in each spatial cell yield a smoothly interpolated RGB sky estimate `B(x,y)`. Its luminance distribution sets an image-relative target `T`, floor, and toe. Eligible sky receives a common offset:

```
W_sky = strength * [1-S(Y;Y_p45,Y_p85)]
        * [1-0.95*max(structured_red,structured_cyan)]
        * star_guard * exclusion_guard
offset = W_sky * max(B_Y(x,y)-T,0)
RGB_sky = RGB_source - offset
```

The common offset retains local RGB differences. A source-derived exponential toe rolls dark values toward the floor. A lower-envelope plane removes only field-wide red/cyan bias above measured noise. Sky tone may change midtone background; strong emission and stellar peaks suppress the sky mask.

For faint red, `E_pixel = R-(G+B)/2` is computed from the **original pixel**. Let `E_broad` be its broad local average, `E_narrow` its narrow average, `P` the fitted color plane, and `N = max(measured_color_noise, 0.08*positive_red_excess_p90)`. The added red is proportional to actual original red:

```
pixel_red = max(min(E_pixel,E_pixel-P-N),0)
local_red = max(E_narrow-P-N,0)
broad_red = max(E_broad-P-N,0)
local_weight = local_red/(local_red+N)
broad_weight = broad_red/(broad_red+N)
red_tone = [1-S(Y;Y_p55,Y_p85)] * [1-S(E_pixel;E_p90,E_p99)]
gate = local_weight*broad_weight*red_tone
       * context*structure*star_guard*cyan_guard*exclusion_guard
desired_red = Halpha_control * image_derived_gain * gate * pixel_red
added_red = headroom * [1-exp(-desired_red/headroom)]
```

The code uses a small epsilon in denominators and smooth gates for color, context, and structure. A neutral original pixel has `pixel_red = 0`, even inside a broad red neighborhood; it cannot receive a painted red fill. The red tone gate decreases above the source's 55th luminance percentile and reaches zero by its 85th percentile. A second image-derived guard fades gains between the original red-excess 90th and 99th percentiles, preventing strongly red midtones from becoming oversaturated. The separate structured-red gain uses the same guards. The faint-only red/cyan and common brightness gains end below the source median. Cyan guards, star guards, per-channel headroom, and an optional exclusion mask limit other changes.

The mask cannot prove faint nebulosity is astrophysical. For a target with colored sky noise, use **Gentle**, **Keep source hue**, or an exclusion mask. Smooth instrumental gradients are reduced by the plane fit, but arbitrary sky contamination remains possible. This approach follows the distinction between sky and nebulosity in [Siril's background-extraction guidance](https://siril.org/tutorials/gradient/) and separate luminance/color treatment in [Siril's GHS guide](https://siril.org/tutorials/ghs/). The formulas here are specific to this script.

## Verify

```sh
node enhance_emission/tests/test_afe.cjs
```

Regression checks cover sky tone, source-proportional faint red, neutral pixels within red neighborhoods, bright filaments, cyan/stars, exclusions, tile independence, determinism, exposure scaling, flat frames, and invalid input. A native PixInsight TIFF render validates the host and output metadata.
