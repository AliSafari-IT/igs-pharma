"""Writes src/pdf-fonts.ts: the shop's own Inter as two static TrueType fonts (see ../README.md).

    python3 -m venv /tmp/fonts && /tmp/fonts/bin/pip install fonttools brotli
    /tmp/fonts/bin/python packages/modules/invoicing/scripts/pdf-fonts.py
"""

import base64
import io
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

REPO = Path(__file__).resolve().parents[4]
SOURCE = REPO / "packages/ui/src/fonts/InterVariable-latin-ext.woff2"
TARGET = REPO / "packages/modules/invoicing/src/pdf-fonts.ts"

# in the font, but nothing to print: NUL, zero width space, byte order mark
UNPRINTABLE = {0, 0x200B, 0xFEFF}


def static_font(weight: int) -> tuple[bytes, list[int]]:
    font = TTFont(SOURCE)
    axes = {axis.axisTag: axis.defaultValue for axis in font["fvar"].axes}
    font = instantiateVariableFont(font, axes | {"wght": weight})
    font.flavor = None
    codepoints = sorted(font.getBestCmap())
    options = subset.Options(layout_features=["kern", "tnum"], hinting=False, notdef_outline=True)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)
    out = io.BytesIO()
    font.save(out)
    return out.getvalue(), codepoints


def ranges(codepoints: list[int]) -> list[list[int]]:
    found: list[list[int]] = []
    for code in codepoints:
        if found and found[-1][1] == code - 1:
            found[-1][1] = code
        else:
            found.append([code, code])
    return found


regular, codepoints = static_font(400)
bold, _ = static_font(700)
printable = ranges([code for code in codepoints if code not in UNPRINTABLE])
TARGET.write_text(
    """/**
 * GENERATED, do not edit: the shop's own Inter (`packages/ui/src/fonts/InterVariable-latin-ext.woff2`) as
 * two static TrueType fonts, base64, so the PDF renderer needs no file at runtime in any image. Made by
 * `packages/modules/invoicing/scripts/pdf-fonts.py`. Licence: ./OFL-Inter.txt.
 */

/** The characters both fonts can print, as inclusive code point ranges. */
export const PRINTABLE_RANGES: readonly (readonly [number, number])[] = [
"""
    + "".join(f"  [{first:#x}, {last:#x}],\n" for first, last in printable)
    + f"""];

export const INTER_REGULAR_TTF =
  "{base64.b64encode(regular).decode()}";

export const INTER_BOLD_TTF =
  "{base64.b64encode(bold).decode()}";
"""
)
print(f"wrote {TARGET.relative_to(REPO)}")
