import { Document, View, Text } from "@react-pdf/renderer";
import { COMPANY } from "@/lib/company";
import { styles, C } from "./theme";
import {
  DocPage, BrandHeader, MetaStrip, Parties, PricedItemsTable, TotalsCard, VatRecap, NoteBox, QrCode, d,
  type Fact,
} from "./components";
import { buildSpdString, spdVariableSymbol } from "./qr";
import { czk, czDate, type InvoiceData } from "./types";
import { invoiceBalance, invoicePaymentLabel } from "./invoice-payments";

function PayRow({ k, v, strong, w = 76 }: { k: string; v?: string; strong?: boolean; w?: number }) {
  if (!v) return null;
  return (
    <View style={{ flexDirection: "row", paddingVertical: 1.6 }}>
      <Text style={{ width: w, color: C.grey }}>{k}</Text>
      <Text style={{ flex: 1, fontWeight: strong ? "bold" : "normal", color: C.ink }}>{v}</Text>
    </View>
  );
}

/** Faktura má odečtené úhrady (zálohy / platby) nebo je zakázka vyrovnaná. */
function hasPayments(data: InvoiceData): boolean {
  return Boolean(data.payments?.length) || data.settled === true;
}

/**
 * Řetězec QR Platby faktury — na částku, která ZBÝVÁ uhradit (po zálohách). Jen se skutečným
 * platným IBANem, v CZK a když něco zbývá; jinak null (QR se nekreslí).
 */
export function invoiceSpd(data: InvoiceData): string | null {
  const cur = data.currency || "CZK";
  if (data.creditNote) return null; // dobropis se neplatí
  if (!data.bank?.iban || cur.toUpperCase() !== "CZK") return null;
  const { due } = invoiceBalance(data.items, data.payments, data.settled);
  if (!(due > 0)) return null;
  return buildSpdString({
    iban: data.bank.iban,
    bic: data.bank.swift,
    amount: due,
    currency: cur,
    variableSymbol: data.variableSymbol,
    dueDate: data.dueDate,
    message: `Faktura ${data.number}`,
  });
}

/** Platební údaje + QR Platba (jen se skutečným IBANem a v CZK). */
function PaymentBox({ data }: { data: InvoiceData }) {
  const cur = data.currency || "CZK";
  const vs = spdVariableSymbol(data.variableSymbol) ?? data.variableSymbol;
  const { due } = invoiceBalance(data.items, data.payments, data.settled);
  const paidUp = hasPayments(data) && due <= 0;
  const spd = invoiceSpd(data);
  return (
    <View
      style={{
        flexDirection: "row",
        marginTop: 14,
        borderWidth: 0.9,
        borderColor: C.line,
        borderRadius: 8,
      }}
      wrap={false}
    >
      <View style={{ width: 3, backgroundColor: C.red, borderRadius: 1.5, marginVertical: 12, marginLeft: 10 }} />
      <View style={{ flex: 1, paddingVertical: 10, paddingLeft: 11, paddingRight: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 6 }}>
          <Text style={[styles.sectionTitle, { marginBottom: 2 }]}>Platební údaje</Text>
          <Text>
            <Text style={{ fontSize: 7.5, color: C.grey }}>{hasPayments(data) ? "Zbývá uhradit  " : "K úhradě  "}</Text>
            <Text style={{ fontSize: 14, fontWeight: "bold", color: C.red }}>{czk(due, cur)}</Text>
          </Text>
        </View>
        {paidUp ? (
          <Text style={{ fontSize: 8.4, fontWeight: "bold", color: C.ink, marginBottom: 4 }}>
            Faktura je uhrazena — neplaťte prosím znovu.
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", borderTopWidth: 0.6, borderColor: C.hair, paddingTop: 5 }}>
          <View style={{ flex: 1.2, paddingRight: 12 }}>
            <PayRow w={56} k="Číslo účtu" v={data.bank?.accountNumber} strong />
            <PayRow w={56} k="Banka" v={data.bank?.bankName} />
            <PayRow w={56} k="IBAN" v={data.bank?.iban} />
            <PayRow w={56} k="BIC / SWIFT" v={data.bank?.swift} />
            {!data.bank?.accountNumber && !data.bank?.iban ? <PayRow k="Způsob úhrady" v={data.paymentMethod} /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <PayRow k="Variabilní symbol" v={vs} strong />
            {data.constantSymbol ? <PayRow k="Konst. symbol" v={data.constantSymbol} /> : null}
            <PayRow k="Splatnost" v={czDate(data.dueDate)} strong />
            {data.bank?.accountNumber || data.bank?.iban ? <PayRow k="Způsob úhrady" v={data.paymentMethod} /> : null}
          </View>
        </View>
      </View>
      {spd ? (
        <View
          style={{
            width: 100,
            alignItems: "center",
            justifyContent: "center",
            borderLeftWidth: 0.9,
            borderColor: C.line,
            paddingVertical: 6,
          }}
        >
          <QrCode text={spd} size={78} />
          <Text style={{ fontSize: 6.8, fontWeight: "bold", color: C.ink, letterSpacing: 0.4 }}>QR Platba</Text>
        </View>
      ) : null}
    </View>
  );
}

export function InvoiceDocument({ data }: { data: InvoiceData }) {
  const cur = data.currency || "CZK";
  const credit = data.creditNote ?? null;
  const paid = !credit && hasPayments(data);
  const { due } = invoiceBalance(data.items, data.payments, data.settled);
  const deductions = (data.payments ?? []).map((p) => ({
    label: invoicePaymentLabel(p),
    amount: p.amount,
    sub: p.net !== null ? `${czk(p.net, cur)} bez DPH` : undefined,
  }));
  const refs: Fact[] = [
    { k: "Č. zákazníka", v: data.customerNumber },
    { k: "Č. dodavatele", v: data.supplierNumberAtCustomer },
    { k: "Kontakt", v: data.customerContact },
  ];

  return (
    <Document title={`${credit ? "Dobropis" : "Faktura"} ${data.number}`} author={COMPANY.name} subject={credit ? "Dobropis — opravný daňový doklad" : "Faktura — daňový doklad"}>
      <DocPage label={`${credit ? "Dobropis" : "Faktura"} ${data.number}`}>
        <BrandHeader kicker={credit ? "Opravný daňový doklad" : "Daňový doklad"} title={credit ? "Dobropis" : "Faktura"} number={data.number} />

        <MetaStrip
          items={[
            { label: "Vystaveno", value: d(data.issueDate) },
            { label: "DUZP", value: d(data.taxableDate) },
            credit ? { label: "K faktuře č.", value: credit.ofNumber, accent: true } : { label: "Splatnost", value: d(data.dueDate), accent: true },
            { label: "Var. symbol", value: spdVariableSymbol(data.variableSymbol) ?? data.variableSymbol },
            { label: "Naše zakázka", value: data.jobNumber },
            { label: "Vaše objednávka", value: data.customerOrderNumber },
          ]}
        />

        <Parties
          supplier={data.supplier}
          customer={data.customer}
          customerFacts={refs}
          customerSmall={[data.customerContactEmail]}
          deliveryAddress={data.deliveryAddress}
          deliveryLabel="Místo dodání"
        />

        <PricedItemsTable items={data.items} currency={cur} />

        <View style={styles.summaryRow} wrap={false}>
          <View style={{ flex: 1, paddingRight: 24 }}>
            <VatRecap items={data.items} currency={cur} />
          </View>
          {paid ? (
            <TotalsCard items={data.items} currency={cur} deductions={deductions} due={{ label: "Zbývá uhradit", amount: due }} />
          ) : (
            <TotalsCard items={data.items} currency={cur} grandLabel={credit ? "K vrácení" : "K úhradě"} />
          )}
        </View>

        {credit ? (
          <NoteBox>
            {`Dobropis k faktuře č. ${credit.ofNumber}${credit.ofIssueDate ? ` ze dne ${czDate(credit.ofIssueDate)}` : ""}. Uvedené částky snižují původní fakturu a vracíme je odběrateli (zápočtem nebo převodem na účet) do ${czDate(data.dueDate)}.${credit.reason ? ` Důvod: ${credit.reason}` : ""}`}
          </NoteBox>
        ) : (
          <PaymentBox data={data} />
        )}

        {data.note ? <NoteBox>{data.note}</NoteBox> : null}

        <View wrap={false}>
          <Text style={styles.legal}>
            {credit ? "Opravný daňový doklad" : "Daňový doklad"} vystavený dle zákona č. 235/2004 Sb., o dani z přidané hodnoty. Evidenční číslo dokladu{" "}
            {data.number}.
            {data.customerOrderNumber
              ? ` Plnění dle Vaší objednávky č. ${data.customerOrderNumber}${data.customerOrderDate ? ` ze dne ${czDate(data.customerOrderDate)}` : ""}.`
              : ""}
            {data.deliveryNoteNumber
              ? ` Dodáno ${data.deliveryNoteNumber.includes(",") ? "dodacími listy" : "dodacím listem"} č. ${data.deliveryNoteNumber}.`
              : ""}
            {paid
              ? " Přijaté úhrady snižují jen částku k úhradě; rekapitulace DPH platí pro celé zdanitelné plnění."
              : ""}
          </Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 8 }}>
            <Text style={{ fontSize: 9, lineHeight: 1.3, color: C.ink }}>Děkujeme za Vaši objednávku a těšíme se na další spolupráci.</Text>
            {data.preparedBy ? (
              <Text style={{ fontSize: 7.4, lineHeight: 1.3, color: C.muted }}>
                Vystavil: <Text style={{ color: C.ink, fontWeight: "bold" }}>{data.preparedBy}</Text>
                {data.contactEmail ? `  ·  ${data.contactEmail}` : ""}
              </Text>
            ) : null}
          </View>
        </View>
      </DocPage>
    </Document>
  );
}
