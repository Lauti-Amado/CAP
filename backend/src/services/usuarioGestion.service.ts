//backend/src/services/usuarioGestion.service.ts
import { prisma } from "../config/prisma";
import type { EstadoUsuario, Prisma, Rol } from "../generated/prisma/client";
import { ErrorQuitarPropioAdministrador } from "../errors/quitarPropioAdministrador.error";
import { ErrorInactivarPropioUsuario } from "../errors/inactivarPropioUsuario.error";
import { PaginaUsuariosDTO, ROLES_GESTIONABLES, UsuarioGestionDTO, toUsuarioGestionDto,} from "../dtos/usuarioGestion.dto";
import { actualizar, eliminarVarias, insertarVarias } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { idDeterministico } from "../db/ids";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { toPaginaDto } from "../dtos/pagina.dto";
import { anularClavesDisponibles, contarClavesDisponibles, crearJuegoDeClaves, rolesUsanClaves } from "./claveRespaldo.service";

const LIMITE_POR_PAGINA = 10;

const include = {
    persona: true,
    roles: { include: { rolAdministrativo: true } },
} satisfies Prisma.UsuarioInclude;

//Lista los usuarios del personal (Administradores y Clasificadores), paginados
export async function listar(pagina: number): Promise<PaginaUsuariosDTO> {
    const where: Prisma.UsuarioWhereInput = {
        roles: { some: { rolAdministrativo: { rol: { in: ROLES_GESTIONABLES } } } },
    };

    const [total, usuarios] = await prisma.$transaction([
        prisma.usuario.count({ where }),
        prisma.usuario.findMany({
            where,
            include,
            orderBy: [{ persona: { apellido: "asc" } }, { persona: { nombre: "asc" } }],
            skip: (pagina - 1) * LIMITE_POR_PAGINA,
            take: LIMITE_POR_PAGINA,
        }),
    ]);

    return toPaginaDto(usuarios.map(toUsuarioGestionDto), total, pagina, LIMITE_POR_PAGINA);
}

export async function obtener(id: string): Promise<UsuarioGestionDTO> {
    const usuario = await prisma.usuario.findUnique({ where: { id }, include });
    if (!usuario) throw new ErrorNoEncontrado("Usuario no encontrado.");

    return toUsuarioGestionDto(usuario);
}

//Reemplaza los roles gestionables de un usuario, tocando solo los que cambian.
//Si la cuenta pasa a poder usar claves de respaldo (clasificador activo sin rol Administrador) recibe un juego,
//y si deja de poder usarlas se anulan las disponibles
export async function actualizarRoles(id: string, rolesNuevos: Rol[], solicitanteId: string): Promise<UsuarioGestionDTO> {
    await enCola(() => actualizarRolesSinCola(id, rolesNuevos, solicitanteId));
    return obtener(id);
}

async function actualizarRolesSinCola(id: string, rolesNuevos: Rol[], solicitanteId: string): Promise<void> {
    const usuario = await prisma.usuario.findUnique({ where: { id }, include });
    if (!usuario) throw new ErrorNoEncontrado("Usuario no encontrado.");

    const deseados = new Set(rolesNuevos);
    if (id === solicitanteId && !deseados.has("Administrador")) {
        throw new ErrorQuitarPropioAdministrador();
    }

    //Solo se miran los roles gestionables: otros (ej. Tesorero) se respetan
    const actuales = usuario.roles.filter(ur => ROLES_GESTIONABLES.includes(ur.rolAdministrativo.rol));
    const rolesActuales = new Set(actuales.map(ur => ur.rolAdministrativo.rol));

    const aQuitar = actuales.filter(ur => !deseados.has(ur.rolAdministrativo.rol));
    const aAgregar = [...deseados].filter(rol => !rolesActuales.has(rol));

    //Se lee antes de escribir: con PowerSync Prisma no ve lo escrito dentro de la transacción
    const rolesAdministrativos = aAgregar.length > 0
        ? await prisma.rolAdministrativo.findMany({ where: { rol: { in: aAgregar } } })
        : [];

    //Todos los roles (también los no gestionables), antes y después del cambio
    const todosAntes = usuario.roles.map(ur => ur.rolAdministrativo.rol);
    const quitados = new Set(aQuitar.map(ur => ur.rolAdministrativo.rol));
    const todosDespues = [...todosAntes.filter(rol => !quitados.has(rol)), ...aAgregar];

    const usabaClaves = rolesUsanClaves(todosAntes);
    const usaClaves = rolesUsanClaves(todosDespues);
    //Un inactivo no recibe claves: las recibe al reactivarlo (cambiarEstado)
    const darClaves = usaClaves && !usabaClaves && usuario.estado === "Activo" && (await contarClavesDisponibles(id)) === 0;
    const anularClaves = usabaClaves && !usaClaves;

    await escribir(async (ejecutor) => {
        if (aQuitar.length > 0) {
            await eliminarVarias(ejecutor, "UsuarioRol", aQuitar.map(ur => ur.id));
        }
        if (rolesAdministrativos.length > 0) {
            // Id determinístico: el mismo rol para el mismo usuario es siempre la misma fila
            await insertarVarias(ejecutor, "UsuarioRol", rolesAdministrativos.map(ra => ({
                id: idDeterministico("UsuarioRol", id, ra.id),
                usuarioId: id,
                rolAdministrativoId: ra.id,
            })));
        }
        if (darClaves) await crearJuegoDeClaves(ejecutor, id);
        if (anularClaves) await anularClavesDisponibles(ejecutor, id);
    });
}

//Pasa un usuario a Activo o Inactivo. Un inactivo no puede iniciar sesión (ni con clave de respaldo) y no tiene claves:
//al desactivarlo se anulan las disponibles y al reactivarlo, si es un clasificador sin rol Administrador, recibe un juego nuevo
export async function cambiarEstado(id: string, estado: EstadoUsuario, solicitanteId: string): Promise<UsuarioGestionDTO> {
    await enCola(() => cambiarEstadoSinCola(id, estado, solicitanteId));
    return obtener(id);
}

async function cambiarEstadoSinCola(id: string, estado: EstadoUsuario, solicitanteId: string): Promise<void> {
    const usuario = await prisma.usuario.findUnique({ where: { id }, include });
    if (!usuario) throw new ErrorNoEncontrado("Usuario no encontrado.");

    //Quien pide el cambio es un administrador activo: si no puede inactivarse, siempre queda al menos uno
    if (id === solicitanteId && estado === "Inactivo") throw new ErrorInactivarPropioUsuario();
    if (usuario.estado === estado) return;

    const roles = usuario.roles.map(ur => ur.rolAdministrativo.rol);

    await escribir(async (ejecutor) => {
        await actualizar(ejecutor, "Usuario", id, { estado });
        if (estado === "Inactivo") {
            await anularClavesDisponibles(ejecutor, id);
        } else if (rolesUsanClaves(roles)) {
            await crearJuegoDeClaves(ejecutor, id);
        }
    });
}