/** Units of a customer order line that are neither delivered nor already being made. */
export function producibleQty(item) {
  return item.yantra ? Math.ceil(Math.max(0, item.pendingQty - (item.inProductionQty || 0))) : 0;
}
