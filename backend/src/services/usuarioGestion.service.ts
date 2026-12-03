//backend/src/services/usuarioGestion.service.ts
import { prisma } from "../config/prisma";
import type { Prisma, Rol } from "../generated/prisma/client";
import { ErrorQuitarPropioAdministrador } from "../errors/quitarPropioAdministrador.error";
import { PaginaUsuariosDTO, ROLES_GESTIONABLES, UsuarioGestionDTO, toUsuarioGestionDto,} from "../dtos/usuarioGestion.dto";
import { eliminarVarias, insertarVarias } from "../db/escritura";
import { enCola, escribir } from "../db/transaccion";
import { idDeterministico } from "../db/ids";
import { ErrorNoEncontrado } from "../errors/errorNoEncontrado.error";
import { toPaginaDto } from "../dtos/pagina.dto";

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

//Reemplaza los roles gestionables de un usuario, tocando solo los que cambian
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
    });
}