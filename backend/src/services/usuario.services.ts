//backend/src/servies/usuario.services.ts
import { prisma } from "../config/prisma";
import type { Prisma } from "../generated/prisma/client";
import type { Login, LoginContingencia } from "../validations/usuario.validations";
import { consumir } from "./claveRespaldo.service";
import { TokenPayload, UsuarioDTO, toUsuarioDto } from "../dtos/usuario.dto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { JWT_SECRET, JWT_EXPIRES_IN } from "../config/env";
import { ErrorUsuarioInactivo } from "../errors/usuarioInactivo.error";

type UsuarioSesion = Parameters<typeof toUsuarioDto>[0];
type Sesion = { token: string; usuario: UsuarioDTO };

//Todo lo que necesita el DTO de sesión
const incluirSesion = {
    roles: { include: { rolAdministrativo: true } },
    persona: { include: { corredor: { include: { contactoEmergencia: true, aptosMedicos: true, afiliacion: true } } } },
} satisfies Prisma.UsuarioInclude;

//Firma el token y arma la respuesta de sesión (la usan todos los tipos de login)
function emitirSesion(usuario: UsuarioSesion): Sesion {
    const roles = usuario.roles.map(r => r.rolAdministrativo.rol);
    const payload: TokenPayload = { id: usuario.id, roles };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

    return { token, usuario: toUsuarioDto(usuario) };
}

//Encontrar usuario por id
export async function findById(id: string): Promise<UsuarioDTO | null> {
    const usuario = await prisma.usuario.findUnique({ where: { id }, include: incluirSesion });
    if (!usuario) return null;

    return toUsuarioDto(usuario);
}

//Un usuario inactivo pierde la sesión aunque su token siga vigente (lo usa authenticate en cada pedido)
export async function estaActivo(id: string): Promise<boolean> {
    const usuario = await prisma.usuario.findUnique({ where: { id }, select: { estado: true } });
    return usuario?.estado === "Activo";
}

//Login
export async function login(datos: Login): Promise<Sesion | null> {
    const usuario = await prisma.usuario.findUnique({
        where: { email: datos.email },
        include: incluirSesion,
        omit: { passwordHash: false }, //Por defecto no trae el passwordHash. El login lo necesita y por eso se pide
    });
    if (!usuario) return null;

    const coincide = await bcrypt.compare(datos.password, usuario.passwordHash);
    if (!coincide) return null;

    //Se avisa solo después de comprobar la contraseña, para no revelar el estado de una cuenta ajena
    if (usuario.estado !== "Activo") throw new ErrorUsuarioInactivo();

    return emitirSesion(usuario);
}

//Login de contingencia: email de la cuenta + clave de respaldo de uso único.
//Solo para clasificadores: los administradores ingresan únicamente con contraseña.
export async function loginContingencia(datos: LoginContingencia): Promise<Sesion | null> {
    const usuario = await prisma.usuario.findUnique({
        where: { email: datos.email },
        include: incluirSesion,
    });
    if (!usuario || usuario.estado !== "Activo") return null;

    //Se chequea antes de consumir para no gastar la clave
    const roles = usuario.roles.map(ur => ur.rolAdministrativo.rol);
    if (roles.includes("Administrador") || !roles.includes("Clasificador")) return null;

    const consumida = await consumir(datos.clave, usuario.id);
    if (!consumida) return null;

    return emitirSesion(usuario);
}