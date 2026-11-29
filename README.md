# Fichero Naty

Fichero online de clientas y ventas de ropa a domicilio: clientas con talles y dirección, ventas por prenda (costo y precio), cobro en dos mitades (al entregar y al mes), compras de stock y números del mes.

- Front: Vite + React + Tailwind.
- API: Cloudflare Pages Functions (`functions/api`).
- Base: Cloudflare D1 (las tablas se crean solas en el primer pedido).
- Login: una contraseña. La primera vez se crea con un código de un solo uso (en el código solo queda su hash).

## Desarrollo
```
npm install
npm run build && npx wrangler pages dev dist
```

## Producción
Cloudflare Pages conectado a este repo (build `npm run build`, salida `dist`). La base D1 `ficheronaty` está en `wrangler.toml`.
Copia de seguridad: Números → "Descargar copia de seguridad" (JSON con todo).

Web hecha por Cono.
