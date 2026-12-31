//backend/src/controllers/auth.controller.ts
import { CookieOptions, Request, Response } from "express";
import * as authService from "../services/usuario.services";
import { iniciarSincronizacionSegura } from "../sync/sesionSincronizacion";
import { COOKIE_MAX_AGE_MS, COOKIE_SECURE } from "../config/env";

const opcionesCookie: CookieOptions = {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "strict" //Para evitar CSRF
};

//Settea la cookie de sesión en la response (internamente hace un Set-Cookie)
function guardarSesion(res: Response, token: string) {
    res.cookie("token", token, { ...opcionesCookie, maxAge: COOKIE_MAX_AGE_MS });
}

export async function login(req: Request, res: Response) {
    const resultado = await authService.login(req.body);
    if (!resultado) return res.status(401).json({ error: "Credenciales inválidas" });

    guardarSesion(res, resultado.token);

    iniciarSincronizacionSegura(resultado.usuario);
    return res.json(resultado.usuario); //No se devuelve el token! Lo tiene el header de la response
}

export async function logout(req: Request, res: Response) {
    //Limpia la cookie (hace que cuando el cliente recibe la response, limpie el token)
    res.clearCookie("token", opcionesCookie);

    return res.status(200).json({ message: "Sesión cerrada correctamente" });
}

export async function yo(req: Request, res: Response) {
    const usuario = await authService.findById(req.usuario!.id);
    if (!usuario) return res.status(404).json({ error: "Usuario no encontrado" });

    // Al reabrir la app con la sesión guardada no hay login: el frontend pide /auth/yo. Sin esto, la notebook no
    // sincronizaba hasta que alguien volviera a iniciar sesión. Si ya sincroniza con este usuario, no hace nada
    iniciarSincronizacionSegura(usuario);
    return res.json(usuario);
}

export async function loginContingencia(req: Request, res: Response) {
    const resultado = await authService.loginContingencia(req.body);
    if (!resultado) return res.status(401).json({ error: "Email o clave de respaldo inválidos" });

    guardarSesion(res, resultado.token);

    iniciarSincronizacionSegura(resultado.usuario);
    return res.json(resultado.usuario);
}