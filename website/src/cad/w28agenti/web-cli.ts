/**
 * Balík MCADu z našeho webu (vlna 28, AG28-05). Na npm se nevydává, je tam jen starší verze bez nových příkazů, proto každá
 * rada vede sem. Registr vyrábí scripts/cad-cli-registry.mjs; tutéž adresu zná hák agent-kit/claude/hooks/mcad-guard.mjs.
 */
export const WEB_REGISTRY = "https://www.mnastrojarna.cz/cad/cli/";
export const WEB_NPX = `npx -y --registry=${WEB_REGISTRY} mncad`;
