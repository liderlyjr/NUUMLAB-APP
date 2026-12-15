// Combina la calculadora de dos PCs (este y la cuenta) usando la última versión que ambos conocían.
// Perfiles y productos se combinan uno a uno por id; lo que se está escribiendo ahora (form, perfil
// elegido) es de cada PC y no viaja.

type Item = { id: string }
type Calc = { perfiles?: Item[]; productos?: Item[]; actual?: string; form?: unknown; [k: string]: unknown }

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export function mergeList<T extends Item>(base: T[] | undefined, mine: T[] = [], theirs: T[] = []): T[] {
  const b = new Map((base ?? []).map((x) => [x.id, x]))
  const t = new Map(theirs.map((x) => [x.id, x]))
  const out: T[] = []
  const seen = new Set<string>()
  for (const m of mine) {
    seen.add(m.id)
    const th = t.get(m.id)
    const bs = b.get(m.id)
    if (th) out.push(same(m, bs) ? th : m)
    else if (!bs || !same(m, bs)) out.push(m) // nuevo aquí, o borrado allí pero cambiado aquí
  }
  for (const th of theirs) {
    if (seen.has(th.id)) continue
    const bs = b.get(th.id)
    if (!bs || !same(th, bs)) out.push(th) // nuevo allí, o borrado aquí pero cambiado allí
  }
  return out
}

export function mergeCalc(base: unknown, mine: unknown, theirs: unknown): unknown {
  const m = (mine ?? {}) as Calc
  const t = (theirs ?? {}) as Calc
  const b = (base ?? null) as Calc | null
  if (!theirs) return mine
  if (!mine) return theirs
  const out: Calc = { ...t, ...m }
  out.perfiles = mergeList(b?.perfiles, m.perfiles, t.perfiles)
  out.productos = mergeList(b?.productos, m.productos, t.productos)
  if (!out.perfiles.length) out.perfiles = m.perfiles?.length ? m.perfiles : t.perfiles ?? []
  if (out.actual && !out.perfiles.some((p) => p.id === out.actual)) out.actual = out.perfiles[0]?.id
  return out
}
