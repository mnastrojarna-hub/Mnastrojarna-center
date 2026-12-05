import type { AnyIcon } from "@/components/icons";
import type { Locale } from "@/i18n/config";

type CadOverviewCopy = {
  title: string;
  description: string;
  headline: string;
  headlineDetail: string;
  intro: string;
  open: string;
  documentation: string;
  modelAlt: string;
  socialAlt: string;
  featuresTitle: string;
  features: { icon: AnyIcon; title: string; text: string }[];
  formatsTitle: string;
  formats: { name: string; text: string }[];
  drawingAlt: string;
  searchTitle: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchButton: string;
  agentGuide: string;
  faqTitle: string;
  faq: { q: string; a: string }[];
};

export const CAD_OVERVIEW = {
  cs: {
    title: "Online 3D CAD zdarma pro modelování dílů a sestav",
    description: "Bezplatný 3D CAD program v prohlížeči. Modelujte díly a sestavy, prohlížejte a měřte STEP a STL a vytvářejte 2D výrobní výkresy.",
    headline: "Online 3D CAD zdarma",
    headlineDetail: "pro díly a sestavy",
    intro: "V online CAD editoru navrhnete díl, sestavíte mechanismus a připravíte výkres pro výrobu. Mnástrojárna CAD běží přímo v prohlížeči, bez instalace a registrace.",
    open: "Spustit online CAD",
    documentation: "Dokumentace CADu",
    modelAlt: "Sestava rámu vstřikovací formy v rozhraní Mnástrojárna CAD",
    socialAlt: "Parametrický model příruby v editoru Mnástrojárna CAD",
    featuresTitle: "CAD nástroje od skici k výrobnímu výkresu",
    features: [
      { icon: "cube", title: "Parametrické 3D modelování", text: "Vysuňte skicu do tělesa, přidejte otvory, kapsy nebo zaoblení. Rozměry a prvky se dají upravit i po vytvoření modelu." },
      { icon: "die", title: "Sestavy a vazby", text: "Umístěte díly v sestavě, nastavte mezi nimi vazby a zkontrolujte kolize. Pro soupis komponent použijte kusovník." },
      { icon: "file", title: "2D kreslení a úprava výkresů online", text: "Vytvořte z modelu pohledy, řezy a kóty. Samostatný 2D editor slouží ke kreslení v hladinách i k úpravám souborů DWG a DXF." },
    ],
    formatsTitle: "Online prohlížeč CAD souborů",
    formats: [
      { name: "STEP a STL", text: "Otevřete soubor STEP (.step, .stp) nebo STL v prohlížeči. 3D model můžete otáčet, měřit na něm vzdálenosti a exportovat ho." },
      { name: "DWG a DXF", text: "Otevření, úprava a uložení 2D výkresů." },
      { name: "PDF", text: "Export výkresových listů pro výrobu a tisk." },
    ],
    drawingAlt: "Okótovaný výkres příruby s několika pohledy a výkresovým razítkem",
    searchTitle: "Najděte postup v dokumentaci",
    searchLabel: "Příkaz, nástroj nebo formát souboru",
    searchPlaceholder: "Např. STEP nebo kótování",
    searchButton: "Hledat v návodu",
    agentGuide: "Návod a schéma pro AI agenty",
    faqTitle: "Časté dotazy",
    faq: [
      { q: "Mohu CAD používat zdarma i při práci pro firmu?", a: "Ano. Mnástrojárna CAD je zdarma pro osobní i komerční použití." },
      { q: "Jak si model uložím na později?", a: "Uložte projekt jako soubor .mncad. Při dalším otevření můžete pokračovat v práci s uloženými prvky a výkresy." },
      { q: "Kam se ukládají data při sdílení?", a: "Při práci se model zpracovává v prohlížeči. Při sdílení přes úložiště se na server uloží kopie zašifrovaná v prohlížeči." },
    ],
  },
  en: {
    title: "Free online 3D CAD software for parts and assemblies",
    description: "Free online 3D CAD software for parametric modelling. Design parts and assemblies, view STEP and STL models and create 2D technical drawings in your browser.",
    headline: "Free online 3D CAD",
    headlineDetail: "for parts and assemblies",
    intro: "Model parts, build assemblies and prepare technical drawings in one browser-based CAD editor. Mnástrojárna CAD requires no installation or account.",
    open: "Open online CAD",
    documentation: "CAD documentation",
    modelAlt: "Injection mould base assembly in the Mnástrojárna CAD interface",
    socialAlt: "Parametric flange model in the Mnástrojárna CAD editor",
    featuresTitle: "CAD tools from first sketch to manufacturing drawing",
    features: [
      { icon: "cube", title: "Parametric 3D modelling", text: "Extrude a sketch to make a solid, add holes, pockets or fillets, and edit dimensions and features as the design evolves." },
      { icon: "die", title: "Assemblies and mates", text: "Position parts, define mates and check for interference. Use a bill of materials to list the components." },
      { icon: "file", title: "Online CAD drawing and editing", text: "Create 2D drawings with layers, object snaps and dimensions, or edit a DWG or DXF file. Generate drawing views and sections from a 3D model." },
    ],
    formatsTitle: "Online CAD viewer and file formats",
    formats: [
      { name: "STEP and STL", text: "Open STEP (.step, .stp) or STL files in your browser. Rotate the 3D model, measure distances and export the geometry." },
      { name: "DWG and DXF", text: "Open, edit and save 2D drawings." },
      { name: "PDF", text: "Export drawing sheets for manufacture and printing." },
    ],
    drawingAlt: "Dimensioned flange drawing with several views and a title block",
    searchTitle: "Find instructions in the documentation",
    searchLabel: "Command, tool or file format",
    searchPlaceholder: "For example STEP or dimensions",
    searchButton: "Search documentation",
    agentGuide: "AI agent quick reference",
    faqTitle: "Frequently asked questions",
    faq: [
      { q: "Can I use the CAD for commercial work for free?", a: "Yes. Mnástrojárna CAD is free for personal and commercial use." },
      { q: "How do I save a model to work on later?", a: "Save your project as an .mncad file. Open it again to continue working with your saved features and drawings." },
      { q: "Where are my files stored when I share a link?", a: "The model is processed in your browser as you work. When you share via the storage service, your browser encrypts a copy before sending it to the server." },
    ],
  },
  de: {
    title: "Kostenloses Online-3D-CAD für Bauteile und Baugruppen",
    description: "Kostenlose 3D-CAD-Software im Browser. Konstruieren Sie Teile und Baugruppen, betrachten und messen Sie STEP- und STL-Modelle und erstellen Sie 2D-Zeichnungen.",
    headline: "Kostenloses 3D-CAD online",
    headlineDetail: "für Bauteile und Baugruppen",
    intro: "Konstruieren Sie Teile und Baugruppen oder erstellen Sie Fertigungszeichnungen im Online-CAD-Editor. Mnástrojárna CAD läuft direkt im Browser, ohne Installation oder Anmeldung.",
    open: "Online-CAD starten",
    documentation: "CAD-Dokumentation",
    modelAlt: "Aufbau eines Spritzgießwerkzeugs im Editor von Mnástrojárna CAD",
    socialAlt: "Parametrisches Flanschmodell im Editor von Mnástrojárna CAD",
    featuresTitle: "CAD-Werkzeuge von der Skizze zur Fertigungszeichnung",
    features: [
      { icon: "cube", title: "Parametrische 3D-Modellierung", text: "Extrudieren Sie eine Skizze zu einem Körper und fügen Sie Bohrungen, Taschen oder Rundungen hinzu. Maße und Features bleiben bearbeitbar." },
      { icon: "die", title: "Baugruppen und Verknüpfungen", text: "Positionieren und verknüpfen Sie Bauteile, prüfen Sie Baugruppen auf Kollisionen und erfassen Sie die Komponenten in einer Stückliste." },
      { icon: "file", title: "2D-Zeichnungen online erstellen und bearbeiten", text: "Leiten Sie Ansichten, Schnitte und Bemaßungen aus dem Modell ab. Im 2D-Editor zeichnen Sie auf Layern und bearbeiten DWG- und DXF-Dateien." },
    ],
    formatsTitle: "Online-CAD-Viewer und Dateiformate",
    formats: [
      { name: "STEP und STL", text: "Öffnen Sie STEP-Dateien (.step, .stp) oder STL-Dateien im Browser. Drehen Sie das 3D-Modell, messen Sie Abstände und exportieren Sie die Geometrie." },
      { name: "DWG und DXF", text: "2D-Zeichnungen öffnen, bearbeiten und speichern." },
      { name: "PDF", text: "Zeichnungsblätter für Fertigung und Druck exportieren." },
    ],
    drawingAlt: "Bemaßte Flanschzeichnung mit mehreren Ansichten und Schriftfeld",
    searchTitle: "Anleitungen in der Dokumentation finden",
    searchLabel: "Befehl, Werkzeug oder Dateiformat",
    searchPlaceholder: "Zum Beispiel STEP oder Bemaßung",
    searchButton: "Dokumentation durchsuchen",
    agentGuide: "Kurzreferenz für KI-Agenten",
    faqTitle: "Häufig gestellte Fragen",
    faq: [
      { q: "Darf ich das CAD kostenlos gewerblich nutzen?", a: "Ja. Mnástrojárna CAD ist für die private und gewerbliche Nutzung kostenlos." },
      { q: "Wie speichere ich ein Modell, um später weiterzuarbeiten?", a: "Speichern Sie Ihr Projekt als .mncad-Datei. Wenn Sie die Datei erneut öffnen, können Sie die gespeicherten Features und Zeichnungen weiter bearbeiten." },
      { q: "Wo werden die Daten beim Teilen gespeichert?", a: "Das Modell wird während der Arbeit im Browser verarbeitet. Beim Teilen über den Speicherdienst wird eine im Browser verschlüsselte Kopie auf dem Server gespeichert." },
    ],
  },
} satisfies Record<Locale, CadOverviewCopy>;
