#!/bin/sh
# P and S on a computer, with the fonts of an Android phone in place of those of the computer.
set -eu
fonts=$(realpath "$1")
here=$(cd "$(dirname "$0")" && pwd)
native=$here/../pdf-lab/modules/lab-pdfium/android/src/main
work=$(mktemp -d)
curl -sfL -o "$work/p.tgz" https://github.com/bblanchon/pdfium-binaries/releases/download/chromium%2F8230/pdfium-linux-x64.tgz
echo "c6574db9540041abed514ec5ab51a764a281b9c36bee764b81397ac39ead63a8  $work/p.tgz" | sha256sum -c -
tar xzf "$work/p.tgz" -C "$work"
gcc -O2 -shared -fPIC -I"$work/include" -I"$native/cpp" "$native/cpp/core.c" "$native/cpp/fonts.c" -L"$work/lib" -lpdfium -Wl,-rpath,"$work/lib" -o "$work/core.so"
PYTHONPATH=$(python3 -c 'import numpy, os; print(os.path.dirname(os.path.dirname(numpy.__file__)))')
export PYTHONPATH LAB_CORE=$work/core.so LAB_FONT_FOLDER=$native/assets/pdfium-fonts
pages=$(find "$here/../pdf-lab/modules" -name final-formulaire.pdf -o -name pdfium-polices.pdf -o -name transparence.pdf | sed 's/$/#1/')
for kind in direct isolated no-font; do
  sudo env PYTHONPATH="$PYTHONPATH" LAB_CORE="$LAB_CORE" LAB_FONT_FOLDER="$LAB_FONT_FOLDER" unshare -m sh -c "mount --bind '$fonts' /usr/share/fonts; exec $(command -v python3) '$here/render.py' $kind '$work/out/$kind' 1080 $(echo $pages)"
done
python3 - "$work/out" <<'P'
import glob, os, sys
import numpy as np
for path in sorted(glob.glob(sys.argv[1] + '/direct/*.npy')):
    a = np.load(path)
    for kind in ('isolated', 'no-font'):
        b = np.load(path.replace('/direct/', f'/{kind}/'))
        d = (a != b).any(2)
        print('FONTS', os.path.basename(path), kind, round(100 * d.mean(), 3), '%, rows', sorted({int(y) // 25 * 25 for y in np.where(d)[0]}))
P
gcc -O2 -w -I"$work/include" -I"$native/cpp" "$native/cpp/core.c" "$native/cpp/fonts.c" "$here/live_memory.c" -L"$work/lib" -lpdfium -Wl,-rpath,"$work/lib" -o "$work/live"
all=$(find "$here/../pdf-lab/modules" -name '*.pdf' ! -name piege.pdf | sort -u)
for folder in "" "$LAB_FONT_FOLDER"; do
  echo "LIVE ${folder:+S, fonts of the lab}"
  sudo unshare -m sh -c "mount --bind '$fonts' /usr/share/fonts; exec timeout 120 '$work/live' '$folder' 10 $(echo $all)" | grep -E '^(PDFium|pass|fonts)' | sed 's/^/LIVE /'
done
