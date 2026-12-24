// Buzón de los médicos: consultas, mejoras y quejas para el administrador (ver feedback-core.mjs).
import { handleGet, handlePost } from '../../../feedback-core.mjs';

export const onRequestGet = ctx => handleGet(ctx);
export const onRequestPost = ctx => handlePost(ctx);
