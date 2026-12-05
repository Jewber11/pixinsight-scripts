#!/usr/bin/env bash
set -euo pipefail

module_dir="$(cd "$(dirname "$0")" && pwd)"
sdk="${PCL_ROOT:-/opt/PixInsight}"
out="${WN_BUILD_DIR:-$module_dir/build}"
jobs="${WN_BUILD_JOBS:-8}"

if [[ "$(uname -s)" != Linux || "$(uname -m)" != x86_64 ]]; then
   echo "This build target requires Linux x86-64." >&2
   exit 1
fi
if [[ ! -f "$sdk/include/pcl/MetaModule.h" ]]; then
   echo "Set PCL_ROOT to a PixInsight PCL SDK with headers and source." >&2
   exit 1
fi

mkdir -p "$out"
out="$(cd "$out" && pwd)"
library="${PCL_LIBRARY:-$sdk/lib/x64/libPCL-pxi.a}"
if [[ ! -f "$library" && -z "${PCL_LIBRARY:-}" ]]; then
   if [[ ! -f "$sdk/src/pcl/linux/g++/makefile-x64" ]]; then
      echo "Set PCL_LIBRARY to the matching libPCL-pxi.a." >&2
      exit 1
   fi
   sdk_id="$(sha256sum "$sdk/include/pcl/Defs.h" "$sdk/include/pcl/MetaModule.h" "$sdk/src/pcl/linux/g++/makefile-x64" | sha256sum | cut -c1-16)"
   cache="$out/pcl-$sdk_id"
   library="$cache/lib/libPCL-pxi.a"
   if [[ ! -f "$library" ]]; then
      mkdir -p "$cache/src" "$cache/lib"
      cp -R "$sdk/src/pcl" "$sdk/src/3rdparty" "$cache/src/"
      make -C "$cache/src/pcl/linux/g++" -f makefile-x64 -j"$jobs" \
         PCLINCDIR="$sdk/include" PCLSRCDIR="$cache/src" PCLLIBDIR64="$cache/lib"
   fi
fi
if [[ ! -f "$library" ]]; then
   echo "PCL library not found at $library" >&2
   exit 1
fi

stage="$(mktemp -d "$out/.stage.XXXXXX")"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/bin" "$stage/src/scripts/workflow_navigator"
"${CXX:-g++}" -std=c++20 -O2 -m64 -fPIC -pthread -fvisibility=hidden -fvisibility-inlines-hidden \
   -ffunction-sections -fdata-sections -mavx2 -mfma \
   -D__PCL_LINUX -D__PCL_AVX2 -D__PCL_FMA -isystem "$sdk/include" \
   -shared -Wl,--no-undefined -Wl,--gc-sections \
   "$module_dir/WorkflowNavigatorModule.cpp" "$library" -ldl \
   -o "$stage/bin/WorkflowNavigator-pxm.so"
cp "$module_dir"/../*.js "$module_dir"/../*.jsh "$stage/src/scripts/workflow_navigator/"
cp "$module_dir/README.md" "$stage/README.md"
archive="WorkflowNavigator-1.0.0-linux-x64.zip"
( cd "$stage" && zip -qr "$archive" bin src README.md )
mv -f "$stage/$archive" "$out/$archive"
( cd "$out" && sha256sum "$archive" > "$archive.sha256" )
printf '%s\n' "$out/$archive"
