/**
 * Invitación de Palmstreet de Ohara (dueño 2026-12-31: `palmstreet.com/mx/u/ohara.tcg?scode=0bEbQB9w`).
 *
 * En iPhone «Descargar» abre ESE link (dueño 2026-12-31): la App Store no guarda el referido, y en la página sí va su código.
 * El QR de computadora también, porque lo puede escanear un iPhone. En Android va directo el link de descarga de esa misma
 * página (OneLink de AppsFlyer): abre la Play Store con el referido pegado o, si ya está instalada, la app.
 */
export const PALMSTREET_INVITE_CODE = "URVaXQSs";
const SHOP_CODE = "0bEbQB9w";

const DEEP_LINK = `https://palmstreet.app/mx/u/ohara.tcg?region=MX&scode=${SHOP_CODE}&buyer_referral_code=${PALMSTREET_INVITE_CODE}`;

export const PALMSTREET_APP_URL = `https://palmstreet.onelink.me/qJo2?pid=web&deep_link_value=${encodeURIComponent(DEEP_LINK)}&af_dp=${encodeURIComponent("palmstreet://")}`;
/** El link de invitación tal cual: la página de Ohara en Palmstreet. */
export const PALMSTREET_SHOP_URL = `https://palmstreet.com/mx/u/ohara.tcg?scode=${SHOP_CODE}`;
