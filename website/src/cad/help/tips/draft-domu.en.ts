/** Micro tips of the “Drawing” tab of the 2D drawing (wave 27, DD27), English. */
type MicroTip = { what: string; when: string; select?: string; steps: string[]; cmd?: string; note?: string };

export default {
  "draft/zoomFit": {
    what: "Shows the whole drawing across the entire area.",
    when: "After opening a file, or when you get lost in the drawing.",
    steps: ["Click Whole drawing."],
    cmd: "zoom rozsah",
    note: "The button in the lower right corner of the canvas does the same.",
  },
  "draft/zoomWin": {
    what: "Enlarges the place you drag a rectangle around.",
    when: "A small detail or a dense group of dimensions.",
    steps: ["Click Zoom window.", "Drag a rectangle around the detail; a single tap enlarges the place three times."],
    cmd: "zoom okno 0,0 50,50",
    note: "The magnifier switches off by itself after use. It also works while drawing.",
  },
  "draft/pan": {
    what: "Moves the drawing by dragging with the left button or a finger.",
    when: "Without a mouse wheel, on a touchpad and on a phone.",
    steps: ["Click Pan and drag the drawing.", "Click again or press Esc to switch panning off."],
    cmd: "zoom střed 60,40 100",
  },
  "draft/meas": {
    what: "Measures a line length, hole diameter, radius, dimension or the distance of two points.",
    when: "You need a size that is not dimensioned in the drawing.",
    steps: ["Click Measure.", "Click a line or a circle, or two points.", "The result appears in large type; a button turns it into a dimension."],
    cmd: "změřit 0,0 120,80",
    note: "Clicking a second parallel line shows the spacing. Measuring goes on until you press Done.",
  },
  "draft/measAngle": {
    what: "Measures the angle between two lines.",
    when: "Checking a taper, a chamfer or a rotation.",
    steps: ["Click Angle.", "Click the first and the second line."],
    cmd: "změřit úhel e1 e2",
    note: "It matters which side of a line you click: the angle at the picked ends is measured.",
  },
  "draft/measArea": {
    what: "Measures the area inside an outline. Holes are subtracted.",
    when: "Material use, painting, cut parts.",
    steps: ["Click Area.", "Click inside the shape."],
    cmd: "změřit plocha 60,40",
    note: "The outline must be closed. Centre lines and dashed lines do not count as a boundary.",
  },
  "draft/scaleFix": {
    what: "Rescales the drawing to a size you know. Also separately in X and Y.",
    when: "A dimension shows 4.72 and the part has 120, or the drawing is squeezed in width only.",
    steps: ["Click Fix scale and then a dimension or a line of known size.", "Type the real size and choose the axes.", "Check the preview and press Fix."],
    cmd: "opravit-měřítko 0,0 60,0 120",
    note: "The whole fix is one Undo step. With different axes circles become ellipses; the window says so.",
  },
  "draft/use3d": {
    what: "Turns the drawing into a sketch and straight into a 3D part. Frame, dimensions, texts and axes are left out.",
    when: "You have a DXF or DWG and need a 3D model for machining or cutting.",
    steps: ["Click Sketch to 3D and choose the view.", "Choose Extrude and the thickness, Revolve, or Sketch only.", "Check the preview: a closed outline is black, an open one is red."],
    cmd: "usesketch extrude 12",
    note: "Small gaps between lines are joined. It can also go into an open part, for example as a cut.",
  },
  "draft/pdf2d": {
    what: "Saves the drawing as PDF, PNG or SVG. It shows a sheet preview first.",
    when: "Printing for the shop, e-mail to a customer, archive.",
    steps: ["Click PDF.", "Paper and scale are suggested, you can change them.", "Click Save."],
    cmd: "tisk model pdf A4 mono",
    note: "Lines and texts are vectors. The whole drawing, a window area, or a sheet from the DWG.",
  },
  "draft/convert2d": {
    what: "Converts DWG to DXF, DXF to DWG or both to PDF, even several files at once.",
    when: "A laser or CAM needs DXF, a customer an older DWG.",
    steps: ["Click Convert DWG / DXF and add more files if needed.", "Choose the format and version and press Convert.", "Read the check and save the file."],
    cmd: "ověřit-převod dwg R2010",
    note: "The result is read back and compared at once. You see what an older format cannot hold before saving.",
  },
} as Record<string, MicroTip>;
