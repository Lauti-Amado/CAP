//backend/src/config/env.ts
import "dotenv/config";
import type { SignOptions } from "jsonwebtoken";

function obligatorio(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta ${nombre} en el .env`);
  return valor;
}

export const JWT_SECRET = obligatorio("JWT_SECRET");
export const CLAVES_RESPALDO_SECRET = obligatorio("CLAVES_RESPALDO_SECRET");

//Una sola duración para la sesión: el JWT y la cookie vencen juntos
const DURACION_SESION_SEGUNDOS = 12 * 60 * 60;
export const JWT_EXPIRES_IN: SignOptions["expiresIn"] = DURACION_SESION_SEGUNDOS;
export const COOKIE_MAX_AGE_MS = DURACION_SESION_SEGUNDOS * 1000;

//Empaquetada, Electron sirve por http://127.0.0.1 y una cookie secure solo viaja por HTTPS
export const COOKIE_SECURE = process.env.NODE_ENV === "production" && process.env.IS_PACKAGED !== "true";

export const SALT_ROUNDS = 10;