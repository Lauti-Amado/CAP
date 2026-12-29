//backend/src/errors/inactivarPropioUsuario.error.ts
import { BaseError } from "./base.error";

export class ErrorInactivarPropioUsuario extends BaseError {
    readonly statusCode = 409;
    constructor(
        message: string = "No podés ponerte inactivo a vos mismo."
    ) {
        super(message);
    }
}