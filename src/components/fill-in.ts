/**
 * New content fades in piece by piece where it stands, which makes a page change read as
 * the panel being refilled. If the cube is on its way to a new place, the content waits for
 * it to land, so nothing shows up behind it. Spread onto the `sx` of the element that holds the pieces.
 */
export const fillIn = {
  "@keyframes cubik-fill": { from: { opacity: 0 } },
  "& > *": { animation: "cubik-fill 260ms ease-out backwards" },
  "html[data-cube=flying] & > *": { animation: "none", opacity: 0 },
  "& > *:nth-of-type(2)": { animationDelay: "40ms" },
  "& > *:nth-of-type(3)": { animationDelay: "80ms" },
  "& > *:nth-of-type(n + 4)": { animationDelay: "120ms" },
} as const;
