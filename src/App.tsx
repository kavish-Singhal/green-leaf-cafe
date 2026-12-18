import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { CartProvider, useCart } from './lib/cart'
import { MenuPage } from './pages/MenuPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { TrackPage } from './pages/TrackPage'
import { OrdersPage } from './pages/OrdersPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { AdminApp } from './pages/admin/AdminApp'
import { ShoppingBag, Store } from 'lucide-react'

function Header() {
  const { lines, tableNumber } = useCart()
  const count = lines.reduce((n, l) => n + l.quantity, 0)
  return (
    <header className="bg-[#1f4429] text-white sticky top-0 z-30 shadow">
      <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
        <Link to="/" className="flex items-center gap-2 min-w-0">
          <Store className="shrink-0" size={22} />
          <span className="font-bold truncate">Green Leaf Cafe</span>
        </Link>
        <span className="text-xs bg-white/15 rounded-full px-2 py-1 shrink-0">
          {tableNumber ? `Table ${tableNumber}` : 'Takeaway'}
        </span>
        <nav className="ml-auto flex items-center gap-3 text-sm">
          <Link to="/orders">Orders</Link>
          <Link to="/admin" className="opacity-80">Admin</Link>
          <Link to="/?cart=1" className="relative" aria-label="Cart">
            <ShoppingBag size={22} />
            {count > 0 && <span className="absolute -top-2 -right-2 bg-[#d9922b] text-[#1f4429] rounded-full text-[10px] font-bold w-5 h-5 grid place-items-center">{count}</span>}
          </Link>
        </nav>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="text-center text-xs text-neutral-500 py-8 px-4">
      <div>Pay at counter · No online payment yet</div>
      <Link to="/privacy" className="underline">Privacy Notice</Link>
    </footer>
  )
}

export default function App() {
  return (
    <CartProvider>
      <BrowserRouter>
        <Header />
        <main className="max-w-3xl mx-auto px-4 pb-10">
          <Routes>
            <Route path="/" element={<MenuPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/track/:id" element={<TrackPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/admin/*" element={<AdminApp />} />
          </Routes>
        </main>
        <Footer />
      </BrowserRouter>
    </CartProvider>
  )
}
