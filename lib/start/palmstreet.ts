/**
 * Invitación de Palmstreet de Ohara (dueño 2026-12-31: `palmstreet.com/mx/u/ohara.tcg?scode=0bEbQB9w`).
 *
 * El botón usa el link de descarga que trae esa misma página (OneLink de AppsFlyer): iPhone abre la App Store, Android la
 * Play Store con el referido pegado, y con la app ya instalada abre la app. En computadora solo regresa a la página de
 * Palmstreet, así que ahí enseñamos un QR con este mismo link. iPhone no guarda el referido al instalar: por eso también se
 * ve el código, para escribirlo a mano.
 */
export const PALMSTREET_INVITE_CODE = "URVaXQSs";
const SHOP_CODE = "0bEbQB9w";

const DEEP_LINK = `https://palmstreet.app/mx/u/ohara.tcg?region=MX&scode=${SHOP_CODE}&buyer_referral_code=${PALMSTREET_INVITE_CODE}`;

export const PALMSTREET_APP_URL = `https://palmstreet.onelink.me/qJo2?pid=web&deep_link_value=${encodeURIComponent(DEEP_LINK)}&af_dp=${encodeURIComponent("palmstreet://")}`;
/** La tienda de Ohara en la web de Palmstreet (computadora). */
export const PALMSTREET_SHOP_URL = `https://palmstreet.com/mx/u/ohara.tcg?scode=${SHOP_CODE}`;
