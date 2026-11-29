export type Forma = "efectivo" | "transferencia" | "";
export type ClientaResumen = { id: number; nombre: string; telefono: string; compras: number; ultima: string | null; debe: number; a_prueba: number };
export type Item = { id: number; venta_id: number; prenda: string; talle: string; cantidad: number; costo: number; precio: number };
export type Pago = { id: number; cuota_id: number; fecha: string; monto: number; forma: Forma };
export type Cuota = { id: number; venta_id: number; numero: number; monto: number; vence: string; pagado: number; pagos: Pago[] };
export type Venta = { id: number; fecha: string; total: number; costo: number; notas: string; tipo: "venta" | "deuda" | "borrador"; items: Item[]; cuotas: Cuota[] };
export type Clienta = { id: number; nombre: string; telefono: string; direccion: string; talles: string; notas: string; ventas: Venta[] };
export type Cobro = {
  id: number; venta_id: number; numero: number; monto: number; vence: string; pagado: number;
  venta_fecha: string; venta_total: number; tipo: "venta" | "deuda"; clienta_id: number; nombre: string; telefono: string;
};
export type Estadisticas = {
  mes: string; ventas: number; vendido: number; costo: number; ganancia: number; clientas: number; prendas: number;
  cobrado: number; falta_mes: number; deuda: { total: number; vencido: number };
  serie: { mes: string; vendido: number; ganancia: number; cobrado: number; gastado: number }[];
  top: { id: number; nombre: string; total: number; compras: number }[];
  deudoras: { id: number; nombre: string; debe: number; vencido: number }[];
  mas_vendido: { prenda: string; cantidad: number }[];
  primera_venta: string | null;
  gastado: number; compras: number;
};
export type CompraStock = { id: number; fecha: string; monto: number; detalle: string };
