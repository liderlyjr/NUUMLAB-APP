export type OrderState = 'pendiente' | 'diseno' | 'imprimiendo' | 'hecho'
export interface OrderSummary {
  pedidos: { id: string; titulo: string; cliente: string; estado: OrderState | string; creado: number | null; cambio: number | null; foto: string | null; cantidad?: number; /** Para cuándo, AAAA-MM-DD. */ fecha?: string }[]
  /** Cuándo se leyó la lista por última vez (ISO). */
  leido: string
}
export const ORDER_STATES: [OrderState, string][] = [['pendiente', 'Pendiente'], ['diseno', 'En diseño'], ['imprimiendo', 'Imprimiendo'], ['hecho', 'Hecho']]
