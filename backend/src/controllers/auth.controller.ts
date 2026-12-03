//backend/src/controllers/auth.controller.ts
import { Request, Response } from "express";
import * as authService from "../services/usuario.services";
import { iniciarSincronizacionSegura } from "../sync/sesionSincronizacion";

export async function login(req: Request, res: Response) {
    const resultado = await authService.login(req.body);
    if (!resultado) return res.status(401).json({ error: "Credenciales inválidas" });
    
    //Para settear la cookie en la response (internamente hace un Set-Cookie)
    res.cookie("token", resultado.token, {
        httpOnly: true, 
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict", //Para evitar CSRF
        maxAge: 1000 * 60 * 60 * 24 * 30 //30 dias maximo
    });
    
    iniciarSincronizacionSegura(resultado.usuario);
    return res.json(resultado.usuario); //No se devuelve el token! Lo tiene el header de la response
}

export async function logout(req: Request, res: Response) {
    //Limpia la cookie (hace que cuando el cliente recibe la response, limpie el token)
    res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict"
    });
    
    return res.status(200).json({ message: "Sesión cerrada correctamente" });
}

export async function yo(req: Request, res: Response) {
    const usuario = await authService.findById(req.usuario!.id);
    if (!usuario) return res.status(404).json({ error: "Usuario no encontrado" });
    
    return res.json(usuario);
}

export async function loginContingencia(req: Request, res: Response) {
    const resultado = await authService.loginContingencia(req.body);
    if (!resultado) return res.status(401).json({ error: "Email o clave de respaldo inválidos" });

    res.cookie("token", resultado.token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 1000 * 60 * 60 * 2 //Igual que el JWT: 2 horas
    });

    iniciarSincronizacionSegura(resultado.usuario);
    return res.json(resultado.usuario);
}