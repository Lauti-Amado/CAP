//backend/src/errors/usuarioInactivo.error.ts
import { BaseError } from "./base.error";

export class ErrorUsuarioInactivo extends BaseError {
    readonly statusCode = 403;
    constructor(
        message: string = "Tu usuario está inactivo. Pedile a un administrador que lo active."
    ) {
        super(message);
    }
}