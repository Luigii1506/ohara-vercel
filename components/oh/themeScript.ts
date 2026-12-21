/** Sin "use client": el layout (servidor) mete THEME_SCRIPT en <head>. Ver components/oh/theme.tsx. */

export type ThemePref = "marfil" | "noche" | "system";
export type ThemeMode = "marfil" | "noche";

export const THEME_KEY = "ohara-theme";
/** Color de la barra del navegador del celular por modo (= la barra de arriba, azul marino en los dos). */
export const THEME_COLOR: Record<ThemeMode, string> = { marfil: "#102642", noche: "#102642" };

export const THEME_SCRIPT = `(function(){try{var x=location.pathname;if(x.indexOf("/overlay")===0||x.indexOf("/studio")===0||x.indexOf("/admin")===0)return;var p=localStorage.getItem("${THEME_KEY}");var m=p==="marfil"||p==="noche"?p:(window.matchMedia("(prefers-color-scheme: dark)").matches?"noche":"marfil");var d=document.documentElement;d.setAttribute("data-theme",m);d.style.colorScheme=m==="noche"?"dark":"light";var c=document.querySelector('meta[name="theme-color"]');if(c)c.setAttribute("content",m==="noche"?"${THEME_COLOR.noche}":"${THEME_COLOR.marfil}");}catch(e){}})();`;

