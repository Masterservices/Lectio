#!/bin/sh
# Downloads PDFium, built without V8 and XFA by https://github.com/bblanchon/pdfium-binaries.
# The version and the fingerprints are fixed: another file is refused.
set -eu
cd "$(dirname "$0")/android"
base=https://github.com/bblanchon/pdfium-binaries/releases/download/chromium%2F8230
rm -rf pdfium
mkdir pdfium
get() {
  curl -sfL --retry 3 -o pdfium/part.tgz "$base/pdfium-android-$1.tgz"
  echo "$3  pdfium/part.tgz" | sha256sum -c -
  mkdir "pdfium/$2"
  tar xzf pdfium/part.tgz -C "pdfium/$2"
  mv "pdfium/$2/lib/libpdfium.so" "pdfium/$2/"
}
get arm64 arm64-v8a ed3c3ea004f2ebba30b1f9f3866a6fdf16895cf2be135a7d276441e10d07cae8
get x64 x86_64 922abf8b534ad141235f4b8ae42281782b48d7d9d17fc6f91bd290949bc4f1a1
get arm armeabi-v7a f570c5c92f8e199fac362122dab1743e7178c1a4670d763ea22b2d504cd31363
get x86 x86 28afa957eee8ec41f97ea3cbe059daff761aca8adabe81f738189bd0c23367bd
mv pdfium/arm64-v8a/include pdfium/include
rm pdfium/part.tgz
