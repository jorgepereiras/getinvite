import { z } from "zod";

// En el navegador, zod prueba si puede compilar esquemas con `new Function`. La
// CSP lo bloquea sin consecuencias, pero el navegador registraría una infracción
// en cada visita: `jitless` evita el intento. Los esquemas que llegan al
// navegador importan `z` desde aquí.
if (typeof window !== "undefined") z.config({ jitless: true });

export { z };
