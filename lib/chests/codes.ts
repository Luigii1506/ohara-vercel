import { randomInt } from "crypto";
import { CODE_ALPHABET, CODE_LENGTH } from "@/lib/chests/rules";

export const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
