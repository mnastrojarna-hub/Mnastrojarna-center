/** Mikronávody – balík „tvary“ (vlna 27, TV27), en. Klíče: src/cad/help/tips-manifest.ts. */
import type { MicroTip } from "../tips";

export default {
  "prim.prism": {
    what: "Inserts a prism with any number of sides (3 to 100) and flat side faces.",
    when: "Hexagon head of a bolt or nut, square, triangular pin, octagonal bar; with Remove a hexagon socket.",
    steps: ["Choose the Number of sides (buttons for common ones).", "Enter Across flats, Across corners or Side length and the Height.", "Choose the Operation and confirm OK."],
    cmd: "prism 6 18 7.5 at 0 0 40",
    note: "The thread list in the form fills in a bolt head per ISO 4014.",
  },
  "prim.pyramid": {
    what: "Inserts a pyramid with any number of sides, pointed or truncated.",
    when: "Point, small roof, punch lead-in, truncated transition between two similar polygons.",
    steps: ["Choose the Number of sides.", "Enter the Size at the bottom, Size at the top (0 = point) and Height.", "Choose the Operation and confirm OK."],
    cmd: "pyramid 4 30 20 top 10",
    note: "The top size is measured the same way as the bottom one (across flats, corners or side).",
  },
  "prim.wedge": {
    what: "Inserts a wedge: a box whose top face is shorter or ends in a sharp edge.",
    when: "Die cam, stop wedge, angle shim; with Remove a sloping face.",
    steps: ["Enter Length X, Width Y and Height.", "Length at the top 0 = sharp edge, otherwise a flat face remains.", "Choose the Operation and confirm OK."],
    cmd: "wedge 40 20 15 top 10",
    note: "The slope falls towards +X.",
  },
  "prim.torus": {
    what: "Inserts a circular ring given by the outer and the section diameter.",
    when: "O-ring, lifting eye; with Remove an O-ring groove or a radius in a shoulder.",
    steps: ["Enter the Outer diameter and the Section diameter.", "The position is the ring centre, the axis its axis of rotation.", "Choose the Operation and confirm OK."],
    cmd: "torus 40 5",
    note: "The outer diameter must be greater than twice the section.",
  },
} satisfies Record<string, MicroTip>;
