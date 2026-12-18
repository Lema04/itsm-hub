# ADR-005: Autenticación con JWT de acceso y refresh token rotativo

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El proyecto busca demostrar criterio de seguridad. La aplicación es una SPA con una API propia.

## Decisión

- Access token JWT de vida corta (15 minutos).
- Refresh token opaco, guardado hasheado en PostgreSQL, con rotación y detección de reutilización por familia de sesiones.
- Refresh token en cookie HttpOnly, Secure y SameSite, con protección CSRF en los endpoints que usan la cookie.
- Contraseñas con Argon2id.
- Implementación propia, sin librería de autenticación completa.

## Alternativas consideradas

- Sesiones en servidor: más simples y suficientes técnicamente.
- Librería de autenticación completa: pierde valor como evidencia de diseño.

## Consecuencias

- Más código y más superficie de ataque, por lo que requiere tests de seguridad explícitos: token reutilizado, vencido y usuario desactivado.

## Actualización (2026-12-14)

Los detalles de implementación (formato de las contraseñas, de los tokens y de la cookie, protección CSRF y límites de intentos) están en la ADR-029.
