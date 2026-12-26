/** Mikronávody: zakázka, předání, kontroly, předloha a díry na kružnici (vlna 26, AU26-06). */
import type { MicroTip } from "../tips";

export default {
  "job.job": {
    what: "Opens a job, records the customer's brief and keeps a journal of every step.",
    when: "At the start of the work, before you model or draw.",
    steps: ["Click Job, choose the type of work and enter a name.", "Click Start job.", "Paste the brief exactly as received and click Record brief."],
    cmd: "zakázka začít model \"Deska\"",
    note: "Record a later customer change as an addition; the original brief stays.",
  },
  "job.handover": {
    what: "Checks the model, drawing and brief, issues the files and writes the handover message.",
    when: "When the part is finished, or when it cannot be finished without more input.",
    steps: ["Tick the files: PDF drawing, STEP model, shared link.", "Click Hand over and read the open points.", "Copy the message with Copy message."],
    cmd: "předat pdf step",
    note: "If something is missing, enter the reason and click Mark as blocked.",
  },
  "job.checks": {
    what: "Verifies the body, STEP file, assembly, drawing output, shared link and part origin.",
    when: "Before handover and before sending files to the customer.",
    steps: ["Choose what to verify and click the button in that box.", "The result appears below: errors first, then warnings and what is fine."],
    cmd: "kontrola přesně step",
    note: "An exact check of a complex part can take tens of seconds.",
  },
  "job.lists": {
    what: "Lists all holes, cylinders, reference features or the body data at once.",
    when: "Checking diameters, depths and positions without clicking every hole.",
    steps: ["Click Holes, Cylinders, Reference features or Body.", "The list with dimensions appears in the panel."],
    cmd: "měřit díry",
  },
  "job.dims": {
    what: "Shows where the value of every drawing dimension comes from and lets you record it.",
    when: "Before handing over a drawing, and when the customer must confirm a dimension.",
    steps: ["Click List dimension sources.", "Click a dimension without a source and choose one.", "Enter who set the value and when, then click Record source."],
    cmd: "kóty zdroje",
    note: "Customer to supply: the dimension gets a question mark on the drawing.",
  },
  "job.template": {
    what: "Redraws the customer's drawing or prepares a model from it and compares them dimension by dimension.",
    when: "The customer sent a DWG, DXF or PDF drawing.",
    steps: ["Click Choose drawing.", "Click Redraw or Model; MNCAD lists the dimensions of the reference.", "Model the part and click again – the dimensions are compared."],
    cmd: "překreslit \"predloha.dxf\"",
  },
  "holeCircle": {
    what: "Drills a complete bolt circle in one step.",
    when: "Flanges, covers and hubs with holes around the circumference.",
    steps: ["Enter the bolt circle diameter, number of holes and angle of the first hole.", "Enter the hole diameter or thread, depth and counterbore.", "Click Create holes."],
    cmd: "díra 9 skrz polárně Ø216 0 polárně Ø216 180",
    note: "The circle centre is the part origin; enter uneven holes as a list of angles.",
  },
} satisfies Record<string, MicroTip>;
