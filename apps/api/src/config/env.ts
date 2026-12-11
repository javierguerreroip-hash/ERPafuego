import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es requerida'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET es requerida'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  // Contraseña de autorización para eliminar ventas (Evento) y artículos —
  // pedida explícitamente por el negocio como control adicional más allá
  // del rol del usuario. No tiene valor por defecto a propósito, para que
  // nunca quede un valor plano en el código fuente.
  DELETE_AUTH_PASSWORD: z.string().min(1, 'DELETE_AUTH_PASSWORD es requerida'),
  // Clave que usa el Apps Script del dueño para dejar facturas en la bandeja
  // (propuesta 005, etapa 4). Opcional: si no está, esa entrada responde 503.
  BANDEJA_API_KEY: z.string().min(32, 'BANDEJA_API_KEY debe tener al menos 32 caracteres').optional(),
});

export const env = envSchema.parse(process.env);
