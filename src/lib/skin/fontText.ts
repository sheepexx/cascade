import type { SkinFont } from "./maniaAssets";
import { glyphName } from "./maniaAssets";
import { drawTexture, type SkinTexture, type SkinTextureStore } from "./textures";

/**
 * Text set in a skin's bitmap font (score-0.png and friends), as
 * LegacySpriteText sets it: glyphs side by side with `-overlap` spacing, and
 * with fixed width every digit takes the width of the `5` (commas, dots,
 * percent signs and `x` keep their own).
 */

export type FontLayout = {
  glyphs: { texture: SkinTexture; x: number; width: number }[];
  /** In sprite units (768-tall), before scaling. */
  width: number;
  height: number;
};

const FIXED_EXCLUDED = new Set([",", ".", "%", "x"]);

export function layoutFontText(
  textures: SkinTextureStore,
  font: SkinFont,
  text: string,
  { fixedWidth = false, spacing }: { fixedWidth?: boolean; spacing?: number } = {},
): FontLayout | null {
  const gap = spacing ?? -font.overlap;
  const reference = fixedWidth ? textures.get(font.glyphs.get("5")) : null;
  const glyphs: FontLayout["glyphs"] = [];
  let x = 0;
  let height = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const texture = textures.get(font.glyphs.get(glyphName(char)));
    if (!texture) return null;
    const advance =
      reference && !FIXED_EXCLUDED.has(char) ? reference.width : texture.width;
    // A fixed-width glyph sits in the middle of its cell.
    glyphs.push({ texture, x: x + (advance - texture.width) / 2, width: texture.width });
    x += advance + (i < text.length - 1 ? gap : 0);
    height = Math.max(height, texture.height);
  }
  return { glyphs, width: Math.max(0, x), height };
}

/** Whether every character of `text` has a glyph in the font. */
export function fontCovers(font: SkinFont, text: string): boolean {
  for (const char of text) if (!font.glyphs.has(glyphName(char))) return false;
  return true;
}

/**
 * Draws laid-out text with its top-left at (x, y), each sprite unit `scale`
 * CSS pixels wide.
 */
export function drawFontLayout(
  ctx: CanvasRenderingContext2D,
  layout: FontLayout,
  x: number,
  y: number,
  scaleX: number,
  scaleY = scaleX,
  tint?: (texture: SkinTexture) => CanvasImageSource | undefined,
): void {
  for (const glyph of layout.glyphs) {
    drawTexture(
      ctx,
      glyph.texture,
      x + glyph.x * scaleX,
      y,
      glyph.texture.width * scaleX,
      glyph.texture.height * scaleY,
      tint?.(glyph.texture),
    );
  }
}
