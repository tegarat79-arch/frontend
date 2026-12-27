/**
 * The icon set.
 *
 * One rule for all of them: 16px box, 1.5px stroke, `currentColor`, no fills, and
 * a round cap. Text glyphs (`＋`, `⚙`, `◍`, `▤`) were doing this job before and
 * they are the single biggest reason the page read as a hobby project: every font
 * draws them at a different weight and optical size, so a row of controls looked
 * like a row of accidents.
 */

type IconProps = {
  size?: number
  className?: string
}

function glyph(paths: string[], { size = 16, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

export const IconPlus = (props: IconProps) => glyph(['M12 5v14', 'M5 12h14'], props)

export const IconChevronLeft = (props: IconProps) => glyph(['M14.5 5.5 8 12l6.5 6.5'], props)

/** Take the shelf out of this browser (a file), and put one back. */
export const IconDownload = (props: IconProps) =>
  glyph(['M12 4v10', 'M8 10.5 12 14.5 16 10.5', 'M5 18.5h14'], props)

export const IconUpload = (props: IconProps) =>
  glyph(['M12 14.5V4.5', 'M8 8.5 12 4.5 16 8.5', 'M5 18.5h14'], props)

export const IconChevronRight = (props: IconProps) => glyph(['M9.5 5.5 16 12l-6.5 6.5'], props)

export const IconClose = (props: IconProps) => glyph(['M6.5 6.5l11 11', 'M17.5 6.5l-11 11'], props)

export const IconRefresh = (props: IconProps) =>
  glyph(['M20 12a8 8 0 1 1-2.6-5.9', 'M20 4.5V10h-5.5'], props)

export const IconArrowUp = (props: IconProps) => glyph(['M12 19V5.5', 'M6 11.5 12 5.5l6 6'], props)

export const IconSliders = (props: IconProps) =>
  glyph(['M4 8h9', 'M17 8h3', 'M4 16h3', 'M11 16h9', 'M15 6v4', 'M9 14v4'], props)

/** Inventory: a stack of layers. */
export const IconLayers = (props: IconProps) =>
  glyph(['M12 3.5 20.5 8 12 12.5 3.5 8 12 3.5Z', 'M4 12.5 12 17l8-4.5', 'M4 16.5 12 21l8-4.5'], props)

/** Status: the body as a pulse. */
export const IconPulse = (props: IconProps) =>
  glyph(['M3 12h4l2.5-6 4 12L16 12h5'], props)

/** Mind: a spark. */
export const IconSpark = (props: IconProps) =>
  glyph(['M12 4.5v4', 'M12 15.5v4', 'M4.5 12h4', 'M15.5 12h4', 'M6.8 6.8 9 9', 'M15 15l2.2 2.2', 'M17.2 6.8 15 9', 'M9 15l-2.2 2.2'], props)

/** Missions: a target. */
export const IconTarget = (props: IconProps) => glyph(['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z', 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z'], props)

export const IconEye = (props: IconProps) =>
  glyph(['M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z', 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z'], props)

export const IconArrowRight = (props: IconProps) => glyph(['M4.5 12h14', 'M13 6.5 18.5 12 13 17.5'], props)

export const IconChat = (props: IconProps) =>
  glyph(['M20.5 12.5a7 7 0 0 1-7 7H8l-3.5 2.5v-4.4A7 7 0 0 1 10.5 5.5h3a7 7 0 0 1 7 7Z'], props)

export const IconBolt = (props: IconProps) => glyph(['M13 3.5 5.5 14H11l-1 6.5L18 10h-5l1-6.5Z'], props)

export const IconTool = (props: IconProps) =>
  glyph(['M14.5 4.5a4.5 4.5 0 0 0 5 7l-9.5 9.5a2.5 2.5 0 0 1-3.5-3.5L16 8a4.5 4.5 0 0 1-1.5-3.5Z'], props)
