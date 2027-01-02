// Zástupné objekty dílů velké sestavy se při kreslení neprocházejí, ale výběr a měření je mají pořád (VE28-13).
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { SkipProxies } from "./skip-proxies";

describe("zástupné objekty mimo kreslení", () => {
  it("kreslí se jen viditelné objekty, po snímku i po chybě jsou zpátky všechny", () => {
    const g = new THREE.Group();
    const proxies = Array.from({ length: 50 }, () => new THREE.Mesh());
    for (const p of proxies) p.layers.set(1);
    const own = new THREE.Mesh();
    own.position.set(1, 2, 3);
    g.add(...proxies, own);
    const s = new SkipProxies(g, 1 << 1);
    s.matrices();
    expect(own.matrixWorld.elements[12]).toBe(1);
    expect(g.children.length).toBe(51); // obrysy řezu a skrývání dílů před snímkem vidí všechno
    s.hide();
    expect(g.children).toEqual([own]);
    s.restore();
    expect(g.children.length).toBe(51);
    // snímek spadl před `restore`: další začne s úplným seznamem; díl vyjmutý z dávky (vybraný) se kreslí
    s.hide();
    proxies[0].layers.set(0);
    s.matrices();
    expect(g.children.length).toBe(51);
    s.hide();
    expect(g.children).toEqual([proxies[0], own]);
    s.restore();
  });
});
