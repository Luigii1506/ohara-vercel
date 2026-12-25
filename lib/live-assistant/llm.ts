/** Límites de seguridad que van en todos los prompts que leen el chat. */
export const SAFETY_RULES = [
  "Reglas de cuidado (obligatorias):",
  "- Solo usa lo que la gente escribió en el chat público. No inventes ni supongas.",
  "- NUNCA guardes ni menciones: salud, discapacidad, cuerpo o apariencia, religión, política, orientación o vida sexual, origen étnico, situación económica o deudas, familia o pareja, dónde vive, datos de contacto, nombre real, ni nada que sugiera que es menor de edad.",
  "- El material para bromear es carrilla con cariño (lo que la persona misma presume o repite: su suerte, sus cartas, sus frases, su equipo favorito). Nada que humille o que pueda doler.",
  "- Si alguien parece molesto, triste o en problemas, anótalo como 'tratar con cuidado' en avoid, sin detalles.",
].join("\n");
