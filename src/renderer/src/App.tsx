import React, { useCallback, useEffect, useState } from 'react'
import nuumLogo from './assets/nuum-logo.svg'
import { ScanQR } from './components/ScanQR'
import { ClipboardList, Calculator as CalcIcon, LayoutDashboard, Boxes, Palette, Compass, History, BarChart3, Search, Plus, FileUp, Sun, FileSpreadsheet, FileText, Sparkles, Keyboard, QrCode, ScanLine, Wand2, Settings as SettingsIcon, Wifi, WifiOff, Home as HomeIcon, Users as UsersIcon, LogIn, HandCoins } from 'lucide-react'
import { useData } from './state'
import { useI18n } from './i18n'
import { Dashboard } from './pages/Dashboard'
import { Inventory } from './pages/Inventory'
import { Catalog } from './pages/Catalog'
import { PrintLog } from './pages/PrintLog'
import { Settings } from './pages/Settings'
import { Stats } from './pages/Stats'
import { MakerWorld } from './pages/MakerWorld'
import { Orders } from './pages/Orders'
import { Calculator } from './pages/Calculator'
import { Home } from './pages/Home'
import { Sales } from './pages/Sales'
import type { VentaNueva } from './lib/ventas'
import { Users } from './pages/Users'
import { AccountGate } from './components/AccountGate'
import type { AccountState } from '../../shared/account-types'
import { useTheme } from './theme'
import { Splash } from './components/Splash'
import { Skeleton } from './components/ui'
import { Palette as CommandPalette, type PaletteItem } from './components/Palette'
import { WhatsNew } from './components/WhatsNew'
import { SetupWizard } from './components/SetupWizard'
import { Shortcuts } from './components/Shortcuts'
import { Tour } from './components/Tour'
import { queueJobFile } from './components/PrintCheck'

type Page = 'inicio' | 'usuarios' | 'pedidos' | 'calc' | 'ventas' | 'panel' | 'envanter' | 'katalog' | 'makerworld' | 'gecmis' | 'stats' | 'ayarlar'

const NAV_ALL: { id: Page; key: string; titleKey: string; icon: React.ElementType; group?: string; admin?: boolean }[] = [
  { id: 'inicio', key: 'nav.home', titleKey: 'title.home', icon: HomeIcon },
  { id: 'calc', key: 'nav.calc', titleKey: 'title.calc', icon: CalcIcon, group: 'nav.groupShop' },
  { id: 'pedidos', key: 'nav.orders', titleKey: 'title.orders', icon: ClipboardList, admin: true },
  { id: 'ventas', key: 'nav.sales', titleKey: 'title.sales', icon: HandCoins },
  { id: 'panel', key: 'nav.dashboard', titleKey: 'title.dashboard', icon: LayoutDashboard, group: 'nav.groupFilament' },
  { id: 'envanter', key: 'nav.inventory', titleKey: 'title.inventory', icon: Boxes },
  { id: 'katalog', key: 'nav.catalog', titleKey: 'title.catalog', icon: Palette },
  { id: 'makerworld', key: 'nav.makerworld', titleKey: 'title.makerworld', icon: Compass },
  { id: 'gecmis', key: 'nav.history', titleKey: 'title.history', icon: History },
  { id: 'stats', key: 'nav.stats', titleKey: 'title.stats', icon: BarChart3 },
  { id: 'ayarlar', key: 'nav.settings', titleKey: 'title.settings', icon: SettingsIcon, group: '' },
  { id: 'usuarios', key: 'nav.users', titleKey: 'title.users', icon: UsersIcon, admin: true }
]

export default function App(): React.JSX.Element {
  const [page, setPage] = useState<Page>('inicio')
  const [account, setAccount] = useState<AccountState | null>(null)
  useEffect(() => {
    void window.api.accountGet().then(setAccount)
    return window.api.onAccountChanged(setAccount)
  }, [])
  const isAdmin = account?.user?.role === 'admin'
  const NAV = NAV_ALL.filter((n) => !n.admin || isAdmin)
  const [usersOpened, setUsersOpened] = useState(false)
  useEffect(() => { if (page === 'usuarios') setUsersOpened(true) }, [page])
  // Pedidos se carga en segundo plano desde el principio: así el Inicio puede mostrar su resumen.
  const ordersOpened = !!account?.user && isAdmin
  const { ams, loaded, data, tourOpen, endTour } = useData()
  const { t } = useI18n()
  const { toggle } = useTheme()
  const [help, setHelp] = useState(false)
  const [pal, setPal] = useState(false)
  const [news, setNews] = useState(false)
  const [wizard, setWizard] = useState(false)

  useEffect(() => {
    const go = (p: Page, ev?: string): void => {
      setPage(p)
      if (ev) setTimeout(() => window.dispatchEvent(new Event(ev)), 80)
    }
    const onKey = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      const typing = !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
      const mod = e.ctrlKey || e.metaKey
      if (e.altKey && /^[1-9]$/.test(e.key)) { const n = NAV[Number(e.key) - 1]; if (n) { e.preventDefault(); go(n.id) } }
      else if (mod && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal((p) => !p) }
      else if (mod && !e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); go('panel', 'nuum:pick-job') }
      else if (mod && !e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); go('envanter', 'nuum:new-spool') }
      else if (mod && e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); toggle() }
      else if (!typing && !mod && !e.altKey && (e.key === '?' || e.key === 'F1')) { e.preventDefault(); setHelp((h) => !h) }
      else if (e.key === 'Escape') { setHelp(false); setPal(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, isAdmin])

  // QR de las etiquetas: un lector de QR USB "escribe" el texto muy rápido; también vale pegarlo.
  // Si contiene NUUM:spool:<id>, se abre la ficha de esa bobina.
  const [scan, setScan] = useState(false)
  const openScanned = useCallback((text: string): boolean => {
    const m = /(?:NUUM:spool:|\/nuum\/bobina\/)([A-Za-z0-9_-]+)/.exec(text)
    if (!m) return false
    setPage('envanter')
    setTimeout(() => window.dispatchEvent(new CustomEvent('nuum:open-spool', { detail: m[1] })), 80)
    return true
  }, [])
  const closeScan = useCallback(() => setScan(false), [])
  useEffect(() => {
    const on = (): void => setScan(true)
    window.addEventListener('nuum:scan', on)
    return () => window.removeEventListener('nuum:scan', on)
  }, [])
  useEffect(() => {
    const open = openScanned
    let buf = ''
    let last = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    const onKey = (e: KeyboardEvent): void => {
      const now = performance.now()
      if (now - last > 80) buf = ''
      last = now
      if (e.key === 'Enter') buf += '\n'
      else if (e.key.length === 1) buf += e.key
      else return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        if (buf.length > 12 && open(buf)) {
          const el = document.activeElement as HTMLInputElement | null
          if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) el.blur()
        }
        buf = ''
      }, 150)
    }
    const onPaste = (e: ClipboardEvent): void => {
      const text = e.clipboardData?.getData('text') ?? ''
      if (open(text)) e.preventDefault()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('paste', onPaste, true)
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('paste', onPaste, true); if (timer) clearTimeout(timer) }
  }, [openScanned])

  useEffect(() => {
    if (loaded && !data.settings.setupDone && !data.settings.tourDone) setWizard(true)
  }, [loaded, data.settings.setupDone, data.settings.tourDone])
  useEffect(() => {
    const on = (): void => setWizard(true)
    window.addEventListener('nuum:wizard', on)
    return () => window.removeEventListener('nuum:wizard', on)
  }, [])
  useEffect(() => {
    const on = (): void => setNews(true)
    window.addEventListener('nuum:news', on)
    return () => window.removeEventListener('nuum:news', on)
  }, [])

  // «Apuntar venta» desde la calculadora: abre Ventas con el formulario relleno.
  const [sale, setSale] = useState<VentaNueva | null>(null)
  const saleUsed = useCallback(() => setSale(null), [])
  useEffect(() => {
    const on = (e: Event): void => { setSale((e as CustomEvent<VentaNueva>).detail); setPage('ventas') }
    window.addEventListener('nuum:new-sale', on)
    return () => window.removeEventListener('nuum:new-sale', on)
  }, [])

  const goInv = (q: string): void => {
    setPage('envanter')
    setTimeout(() => window.dispatchEvent(new CustomEvent('nuum:search', { detail: q })), 80)
  }
  const paletteBase: PaletteItem[] = [
    ...NAV.map((n) => ({ id: 'n' + n.id, group: t('pal.pages'), label: t(n.titleKey), icon: n.icon, run: () => setPage(n.id) })),
    { id: 'a-new', group: t('pal.actions'), label: t('kb.new'), icon: Plus, run: () => { setPage('envanter'); setTimeout(() => window.dispatchEvent(new Event('nuum:new-spool')), 80) } },
    { id: 'a-sale', group: t('pal.actions'), label: 'Apuntar venta', icon: HandCoins, run: () => { setSale({}); setPage('ventas') } },
    { id: 'a-3mf', group: t('pal.actions'), label: t('kb.open'), icon: FileUp, run: () => { setPage('panel'); setTimeout(() => window.dispatchEvent(new Event('nuum:pick-job')), 80) } },
    { id: 'a-theme', group: t('pal.actions'), label: t('kb.theme'), icon: Sun, run: toggle },
    { id: 'a-xlsx', group: t('pal.actions'), label: t('exp.xlsx'), icon: FileSpreadsheet, run: () => { void window.api.exportData('xlsx') } },
    { id: 'a-pdf', group: t('pal.actions'), label: t('exp.pdf'), icon: FileText, run: () => { void window.api.exportData('pdf') } },
    { id: 'a-scan', group: t('pal.actions'), label: 'Escanear etiqueta (QR)', icon: ScanLine, run: () => setScan(true) },
    { id: 'a-lab', group: t('pal.actions'), label: t('lab.button'), icon: QrCode, run: () => { void window.api.printLabels(data.spools.filter((x) => !x.archived).map((x) => x.id)) } },
    { id: 'a-news', group: t('pal.actions'), label: t('new.title'), icon: Sparkles, run: () => setNews(true) },
    { id: 'a-keys', group: t('pal.actions'), label: t('kb.title'), icon: Keyboard, run: () => setHelp(true) },
    { id: 'a-wiz', group: t('pal.actions'), label: t('wiz.title'), icon: Wand2, run: () => setWizard(true) }
  ]

  if (!loaded || !account) {
    return (
      <>
        <div className="h-full flex">
          <aside className="w-60 shrink-0 border-r border-ink-700/60 p-5 space-y-3">
            <Skeleton className="h-9 w-40" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </aside>
          <main className="flex-1 p-8 space-y-4">
            <Skeleton className="h-8 w-56" />
            <div className="grid grid-cols-4 gap-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
            <Skeleton className="h-56" />
          </main>
        </div>
        <Splash ready={false} />
      </>
    )
  }

  if (!account.user || account.user.estado === 'papelera' || account.user.alta === false) {
    return (
      <>
        <AccountGate account={account} onChange={setAccount} />
        <Splash ready />
      </>
    )
  }

  const currentTitle = NAV.find((n) => n.id === page)?.titleKey ?? 'title.dashboard'

  // Un 3MF o G-code soltado en cualquier parte de la ventana se comprueba en el Panel.
  const onDrop = (e: React.DragEvent): void => {
    e.preventDefault()
    const f = e.dataTransfer.files[0]
    if (f && /\.(3mf|gcode)$/i.test(f.name)) {
      // En la calculadora el archivo es para calcular el precio; en el resto, para comprobar el filamento.
      if (page === 'calc') { window.dispatchEvent(new CustomEvent('nuum:calc-file', { detail: f })); return }
      setPage('panel')
      queueJobFile(f)
    }
  }

  return (
    <div className="h-full flex" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      {/* Sidebar */}
      <aside className="w-60 shrink-0 bg-ink-850/80 border-r border-ink-700/60 flex flex-col">
        <div className="px-5 py-5 flex items-center gap-2.5">
          <img src={nuumLogo} alt="Nuum Lab" className="w-9 h-9 rounded-xl object-cover" />
          <div>
            <div className="font-semibold text-sm leading-tight">{t('app.title')}</div>
            <div className="text-[11px] text-gray-500 leading-tight">{t('app.subtitle')}</div>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {NAV.map((n) => {
            const Icon = n.icon
            const active = page === n.id
            return (
              <React.Fragment key={n.id}>
              {n.group !== undefined && (
                <div className="px-3 pt-3 pb-1 text-[10.5px] font-semibold tracking-[0.08em] text-gray-500 uppercase">{n.group ? t(n.group) : ''}</div>
              )}
              <button
                data-tour={`nav-${n.id}`}
                onClick={() => setPage(n.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${
                  active
                    ? 'bg-bambu text-on-bambu font-medium'
                    : 'text-gray-400 hover:bg-ink-700/50 hover:text-gray-200'
                }`}
              >
                <Icon size={18} />
                {t(n.key)}
              </button>
              </React.Fragment>
            )
          })}
        </nav>

        <div className="p-3 space-y-2">
          {account.expired && (
            <button onClick={() => void window.api.accountLogin().then(setAccount)} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs bg-accent-coral/15 text-accent-coral">
              <LogIn size={14} /> Sesión caducada: entrar
            </button>
          )}
          <div
            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs ${
              ams.connected ? 'bg-bambu/10 text-bambu' : 'bg-ink-800 text-gray-500'
            }`}
          >
            {ams.connected ? <Wifi size={14} /> : <WifiOff size={14} />}
            {ams.connected ? t('common.printerConnected') : t('common.printerNotConnected')}
          </div>
          <div className="text-center text-[10px] text-gray-600">{t('app.poweredBy')}</div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="px-8 py-5 border-b border-ink-700/50 flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-bold leading-tight">{t(currentTitle)}</h1>
            <div className="text-xs text-gray-500 mt-0.5">
              {page === 'inicio' ? t('home.sub') : page === 'usuarios' ? t('users.sub') : page === 'pedidos' ? t('orders.sub') : page === 'calc' ? t('calc.sub') : page === 'ventas' ? t('sales.sub') : t('inv.headerSub', {
                n: data.spools.filter((s) => !s.archived && s.remainingG > 0).length,
                kg: (data.spools.reduce((a, s) => a + (s.archived ? 0 : s.remainingG), 0) / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' kg'
              })}
            </div>
          </div>
          <button onClick={() => setPal(true)} className="flex items-center gap-2 rounded-xl border border-ink-600 bg-ink-800 px-3 py-2 text-sm text-gray-500 hover:text-gray-300 hover:border-ink-500 transition-colors w-64">
            <Search size={15} /> <span className="flex-1 text-left">{t('pal.button')}</span>
            <kbd className="px-1.5 py-0.5 rounded bg-ink-700/70 text-[10px] font-mono">Ctrl K</kbd>
          </button>
        </header>
        {/* Pedidos se queda abierto al cambiar de pestaña para no recargar claude.ai cada vez. */}
        {ordersOpened && (
          <div className={page === 'pedidos' ? 'flex-1 min-h-0' : 'hidden'}>
            <Orders />
          </div>
        )}
        {usersOpened && isAdmin && (
          <div className={page === 'usuarios' ? 'flex-1 min-h-0' : 'hidden'}>
            <Users />
          </div>
        )}
        <div key={page} className={page === 'pedidos' || page === 'usuarios' ? 'hidden' : 'flex-1 overflow-y-auto px-8 py-6 fade-in'}>
          {page === 'inicio' && <Home go={(p) => setPage(p)} account={account} admin={isAdmin} />}
          {page === 'calc' && <Calculator />}
          {page === 'ventas' && <Sales draft={sale} onDraftUsed={saleUsed} admin={isAdmin} />}
          {page === 'panel' && <Dashboard />}
          {page === 'envanter' && <Inventory />}
          {page === 'katalog' && <Catalog />}
          {page === 'makerworld' && <MakerWorld />}
          {page === 'gecmis' && <PrintLog />}
          {page === 'stats' && <Stats />}
          {page === 'ayarlar' && <Settings />}
        </div>
      </main>
      <Shortcuts open={help} onClose={() => setHelp(false)} />
      <CommandPalette open={pal} onClose={() => setPal(false)} base={paletteBase} openSpool={goInv} />
      <WhatsNew open={news} onClose={() => setNews(false)} />
      {wizard && <SetupWizard onClose={() => setWizard(false)} goSettings={() => setPage('ayarlar')} />}
      {scan && <ScanQR onClose={closeScan} onText={openScanned} />}
      <Splash ready />

      {tourOpen && !wizard && <Tour onNavigate={(p) => setPage(p as Page)} onClose={endTour} />}
    </div>
  )
}
