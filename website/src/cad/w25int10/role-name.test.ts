/**
 * Integrace vlny 25 kola 10: samotné jméno role v názvu dílu („Deska QA“) není delegace kontroly (planý poplach r24z,
 * e2e cad-w25-qr). Delegace se slovesem nebo slovem kontroly mimo roli se hlásí dál (i „Kontrolní deska QA“ – slovo kontroly).
 */
import { describe, expect, it } from "vitest";
import { agentRequests } from "../w25r24z/agent-text";

describe("agent-text × jméno role (integrace kola 10)", () => {
  it.each(["Deska QA", "QA", "Deska QC", "Deska QA rev. B", "Příruba – technolog"])("bez nálezu: %s", (t) => {
    expect(agentRequests(t)).toEqual([]);
  });
  it.each(["Have QA check it", "Ať to QA zkontroluje", "QA by to měla ověřit", "Nechte technologa porovnat rozměry", "Kolega to zkontroluje"])("delegace: %s", (t) => {
    expect(agentRequests(t).length).toBeGreaterThan(0);
  });
});
