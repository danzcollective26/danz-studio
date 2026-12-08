# Escandallo y precio de venta

Ejemplo ilustrativo; no son tarifas reales ni asesoramiento fiscal.

## Coste unitario de referencia
| Concepto | € |
|---|---|
| Prenda | 6,50 |
| DTF | 3,20 |
| Etiquetado | 1,20 |
| Mano de obra | 2,50 |
| Embalaje | 0,60 |
| Indirectos | 0,80 |
| **Total (C)** | **14,80** |

## Fórmula
- `C`: coste por unidad sin IVA deducible.
- `f`: comisión fija por unidad.
- `r`: comisión proporcional sobre el PVP con IVA.
- `t`: tipo de IVA.
- `m`: margen objetivo sobre la venta neta (sin IVA).

```
venta_neta = (C + f) / (1 - m - r·(1 + t))
PVP        = venta_neta · (1 + t)
```

Solo válida si el denominador es positivo. Comprobación: el beneficio es
`venta_neta − C − f − r·PVP = m · venta_neta`. La fórmula es correcta.

Ejemplo con `f = 0,30 €`, `r = 2,9 %`, `t = 21 %`, `m = 40 %`:
denominador = 1 − 0,40 − 0,029·1,21 = 0,56491 → venta neta ≈ 26,73 € →
PVP ≈ 32,34 €. Redondear el PVP de forma explícita (por ejemplo, 32,90 €) y
**recalcular el margen real** tras fijarlo.

## Puntos a confirmar
- Si el IVA soportado **no es deducible** (según el régimen fiscal), `C` debe
  incluirlo. Confirmar con la gestoría.
- Si la comisión se cobra por pedido y no por unidad, repartirla según el tamaño
  medio del pedido.
- Diferenciar margen (sobre venta) de recargo (sobre coste), y beneficio estimado
  de beneficio contable.
