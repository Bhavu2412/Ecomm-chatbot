import { createElement, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownUp,
  ArrowRight,
  Activity,
  BatteryCharging,
  BookOpen,
  Coffee,
  Check,
  ChevronDown,
  CircleHelp,
  CookingPot,
  CupSoda,
  Droplets,
  Flame,
  Heart,
  Headphones,
  Home,
  LampDesk,
  Laptop,
  Leaf,
  LoaderCircle,
  LockKeyhole,
  LogIn,
  LogOut,
  Moon,
  Minus,
  NotebookPen,
  PackageOpen,
  PackageCheck,
  Pencil,
  Plus,
  type LucideIcon,
  Search,
  Send,
  Sofa,
  ShoppingBag,
  Sparkles,
  Speaker,
  TentTree,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import './App.css'

type Page = 'home' | 'products' | 'product-detail' | 'profile' | 'cart' | 'wishlist' | 'admin-add-product'
type Category = { _id: string; name: string; slug: string; description: string }
type Product = {
  _id: string
  name: string
  slug: string
  description: string
  tags: string[]
  price: number
  stock: number
  imageUrl: string
  category: Pick<Category, '_id' | 'name' | 'slug'>
}
type Address = {
  _id: string
  label: string
  recipient: string
  line1: string
  line2: string
  city: string
  state: string
  postalCode: string
  country: string
}
type CartItem = { _id: string; product: Product; quantity: number }
type Order = {
  _id: string
  orderNumber: string
  status: string
  totalAmount: number
  paymentStatus: string
  createdAt: string
  items: { product: { name: string }; quantity: number }[]
}
type Refund = {
  _id: string
  refundNumber: string
  order: { orderNumber: string; status: string } | null
  amount: number
  reason: string
  status: string
  demoOnly: boolean
  createdAt: string
}
type User = { _id: string; username: string; name: string; email: string; role: 'admin' }
type LoginResponse = { message: string; token: string; user: User }
type ChatMessage = { role: 'assistant' | 'user'; text: string }
type ChatSessionSummary = {
  _id: string
  title: string
  updatedAt: string
  lastMessage: string
}
type StoredChatSession = ChatSessionSummary & {
  messages: { role: 'assistant' | 'user'; content: string }[]
}
type ChatSessionMode = 'guest' | 'loading' | 'choose' | 'active'

const safeChatTags = new Set([
  'a', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'hr', 'i',
  'li', 'ol', 'p', 'pre', 'span', 'strong', 'table', 'tbody', 'td', 'th',
  'thead', 'tfoot', 'tr', 'u', 'ul',
])

function renderChatContent(content: string): ReactNode {
  const parsed = new DOMParser().parseFromString(content, 'text/html')

  function renderNodes(nodes: NodeListOf<ChildNode> | NodeList): ReactNode[] {
    return Array.from(nodes).flatMap((node, index) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent || ''
        const parts = text.split(/(\*\*\s*[\s\S]+?\s*\*\*)/g)
        return parts.filter(Boolean).map((part, partIndex) => {
          const bold = part.match(/^\*\*\s*([\s\S]+?)\s*\*\*$/)
          return bold
            ? createElement('strong', { key: `${index}-${partIndex}` }, bold[1])
            : createElement('span', { key: `${index}-${partIndex}` }, part)
        })
      }

      if (!(node instanceof Element)) return []
      const tag = node.tagName.toLowerCase()
      const children = renderNodes(node.childNodes)
      if (!safeChatTags.has(tag)) return children

      if (tag === 'br' || tag === 'hr') return [createElement(tag, { key: index })]
      if (tag === 'a') {
        const href = node.getAttribute('href')
        if (href) {
          try {
            const url = new URL(href, window.location.origin)
            if (url.protocol === 'http:' || url.protocol === 'https:') {
              return [createElement('a', {
                key: index,
                href: url.href,
                target: '_blank',
                rel: 'noopener noreferrer',
              }, children)]
            }
          } catch {
            return children
          }
        }
        return children
      }
      return [createElement(tag, { key: index }, children)]
    })
  }

  return renderNodes(parsed.body.childNodes)
}

const productArtIcons: Record<string, LucideIcon> = {
  'wireless-headphones': Headphones,
  'usb-c-charger': BatteryCharging,
  'desk-lamp': LampDesk,
  'portable-bluetooth-speaker': Speaker,
  'wireless-charging-pad': BatteryCharging,
  'noise-reducing-earbuds': Headphones,
  'ceramic-mug': Coffee,
  'linen-throw': Sofa,
  'soy-candle': Flame,
  'woven-storage-basket': PackageOpen,
  'cotton-cushion-cover': Sofa,
  'glass-water-carafe': CupSoda,
  'pour-over-coffee-set': Coffee,
  'insulated-travel-tumbler': CupSoda,
  'bamboo-cutting-board': CookingPot,
  'cotton-tea-towels': Sparkles,
  'reusable-food-wraps': Leaf,
  'adjustable-laptop-stand': Laptop,
  'recycled-paper-notebook': NotebookPen,
  'ceramic-pen-cup': Pencil,
  'felt-desk-mat': Laptop,
  'eye-rest-pillow': Moon,
  'stretching-yoga-strap': Activity,
  'insulated-water-bottle': Droplets,
  'packable-picnic-blanket': TentTree,
  'canvas-market-tote': BookOpen,
}

const apiUrl = import.meta.env.VITE_API_URL || ''
const tokenStorageKey = 'goodfolk-demo-token'

class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function apiRequest<T>(path: string, token?: string | null, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${apiUrl}/api${path}`, { ...options, headers })
  const result = await response.json().catch(() => ({})) as T & { error?: string }
  if (!response.ok) throw new ApiError(result.error || 'Something went wrong. Please try again.', response.status)
  return result
}

async function streamChatResponse(
  messages: ChatMessage[],
  token: string | null,
  sessionId: string | null,
  signal: AbortSignal,
  onToken: (token: string) => void,
  onNavigate?: (path: '/products' | '/profile') => void,
): Promise<void> {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${apiUrl}/api/chat`, {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      message: messages[messages.length - 1]?.text,
      ...(sessionId
        ? { sessionId }
        : { messages: messages.map(({ role, text }) => ({ role, content: text })) }),
    }),
  })

  if (!response.ok) {
    const result = await response.json().catch(() => ({})) as { error?: string }
    throw new ApiError(result.error || 'Could not reach the chat service.', response.status)
  }
  if (!response.body) throw new Error('The chat response stream is unavailable.')

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let receivedText = false

  function consumeEvent(event: string) {
    const lines = event.split(/\r?\n/)
    const isError = lines.some((line) => line === 'event: error')
    const isNavigate = lines.some((line) => line === 'event: navigate')
    const data = lines
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, ''))
      .join('\n')
    if (!data || data === '[DONE]') return

    let payload: unknown = data
    try {
      payload = JSON.parse(data)
    } catch {
      // Some SSE servers send plain text data.
    }

    if (isError) {
      const error = typeof payload === 'object' && payload !== null && 'error' in payload
        && typeof payload.error === 'string'
        ? payload.error
        : 'The chat service encountered an error.'
      throw new Error(error)
    }

    if (isNavigate && typeof payload === 'object' && payload !== null && 'path' in payload) {
      const path = payload.path
      if (path === '/products' || path === '/profile') onNavigate?.(path)
      return
    }

    const token = typeof payload === 'string' ? payload : ''
    if (token) {
      receivedText = true
      onToken(token)
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    let boundary = buffer.match(/\r?\n\r?\n/)
    while (boundary?.index !== undefined) {
      consumeEvent(buffer.slice(0, boundary.index))
      buffer = buffer.slice(boundary.index + boundary[0].length)
      boundary = buffer.match(/\r?\n\r?\n/)
    }
    if (done) break
  }

  if (buffer.trim()) consumeEvent(buffer)
  if (!receivedText) throw new Error('The chat service returned an empty response.')
}

function getPageFromHash(): Page {
  const candidate = window.location.hash.replace(/^#\/?/, '')
  if (candidate === 'admin/products/new') return 'admin-add-product'
  if (candidate.startsWith('products/')) return 'product-detail'
  return ['products', 'profile', 'cart', 'wishlist'].includes(candidate) ? candidate as Page : 'home'
}

function getProductSlugFromHash() {
  const candidate = window.location.hash.replace(/^#\/?products\//, '')
  if (!candidate || candidate === window.location.hash) return ''
  try {
    return decodeURIComponent(candidate)
  } catch {
    return ''
  }
}

function formatPrice(price: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(price)
}

function getProductArtIcon(product: Product): LucideIcon {
  return productArtIcons[product.slug] || PackageCheck
}

function ProductArtwork({ product }: { product: Product }) {
  const ProductArtIcon = getProductArtIcon(product)
  return (
    <div className="detail-object" aria-hidden="true">
      <span className="detail-object-orbit detail-object-orbit-one" />
      <span className="detail-object-orbit detail-object-orbit-two" />
      <ProductArtIcon className="detail-object-icon" size={112} strokeWidth={1.05} />
      <span className="detail-object-name">{product.name}</span>
      <span className="detail-object-spark">✳</span>
    </div>
  )
}

function App() {
  const queryClient = useQueryClient()
  const [page, setPage] = useState<Page>(() => getPageFromHash())
  const [selectedProductSlug, setSelectedProductSlug] = useState(() => getProductSlugFromHash())
  const [token, setToken] = useState(() => window.localStorage.getItem(tokenStorageKey))
  const [loginOpen, setLoginOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [activeCategory, setActiveCategory] = useState('all')
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [sortOrder, setSortOrder] = useState('featured')
  const [loginError, setLoginError] = useState('')
  const [notice, setNotice] = useState('')
  const [chatOpen, setChatOpen] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [chatSessionId, setChatSessionId] = useState<string | null>(null)
  const [chatSessions, setChatSessions] = useState<ChatSessionSummary[]>([])
  const [chatSessionMode, setChatSessionMode] = useState<ChatSessionMode>('guest')
  const [chatSessionError, setChatSessionError] = useState('')
  const [chatSessionReload, setChatSessionReload] = useState(0)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: 'Hi there! Ask me about a product, your bag, delivery, or this little demo shop.' },
  ])
  const [chatSending, setChatSending] = useState(false)
  const chatTranscriptEnd = useRef<HTMLDivElement>(null)
  const chatRequest = useRef<AbortController | null>(null)
  const [selectedAddress, setSelectedAddress] = useState('')
  const [loginPending, setLoginPending] = useState(false)

  useEffect(() => {
    const handleHashChange = () => {
      setPage(getPageFromHash())
      setSelectedProductSlug(getProductSlugFromHash())
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === tokenStorageKey || event.key === null) {
        setToken(window.localStorage.getItem(tokenStorageKey))
      }
    }
    window.addEventListener('storage', handleStorageChange)
    return () => window.removeEventListener('storage', handleStorageChange)
  }, [])

  useEffect(() => {
    if (!chatOpen) return undefined
    let active = true
    setChatSessionError('')
    setChatSessionId(null)
    if (!token) {
      setChatSessionMode('guest')
      return () => { active = false }
    }

    setChatSessionMode('loading')
    apiRequest<ChatSessionSummary[]>('/chat/sessions', token)
      .then((sessions) => {
        if (!active) return
        setChatSessions(sessions)
        setChatSessionMode('choose')
      })
      .catch((error: unknown) => {
        if (!active) return
        setChatSessionError(error instanceof Error ? error.message : 'Could not load your saved chats.')
        setChatSessionMode('choose')
      })

    return () => { active = false }
  }, [chatOpen, chatSessionReload, token])

  useEffect(() => {
    queryClient.removeQueries({
      predicate: (query) => {
        const [key, queryToken] = query.queryKey
        return typeof key === 'string'
        && (key.startsWith('account-') || key === 'recommend-history')
        && queryToken !== token
      },
    })
    chatRequest.current?.abort()
    chatRequest.current = null
    setChatSending(false)
    setChatSessionId(null)
    setChatSessions([])
    setChatSessionMode(token ? 'loading' : 'guest')
    setChatSessionError('')
    setChatMessages([
      {
        role: 'assistant',
        text: token
          ? 'You’re signed in. I can use your order history and active session to make better recommendations.'
          : 'Hi there! Ask me about a product, your bag, wishlist, or your recent demo orders.',
      },
    ])
  }, [queryClient, token])

  useEffect(() => {
    chatTranscriptEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chatMessages, chatSending])

  const categoriesQuery = useQuery({
    queryKey: ['store-categories'],
    queryFn: () => apiRequest<Category[]>('/categories'),
  })
  const productsQuery = useQuery({
    queryKey: ['store-products'],
    queryFn: () => apiRequest<Product[]>('/products'),
  })
  const profileQuery = useQuery({
    queryKey: ['account-profile', token],
    queryFn: () => apiRequest<User>('/user/profile', token),
    enabled: Boolean(token),
    retry: false,
  })
  const cartQuery = useQuery({
    queryKey: ['account-cart', token],
    queryFn: () => apiRequest<CartItem[]>('/user/cart', token),
    enabled: Boolean(token),
  })
  const wishlistQuery = useQuery({
    queryKey: ['account-wishlist', token],
    queryFn: () => apiRequest<Product[]>('/user/wishlist', token),
    enabled: Boolean(token),
  })
  const addressesQuery = useQuery({
    queryKey: ['account-addresses', token],
    queryFn: () => apiRequest<Address[]>('/user/addresses', token),
    enabled: Boolean(token),
  })
  const ordersQuery = useQuery({
    queryKey: ['account-orders', token],
    queryFn: () => apiRequest<Order[]>('/orders', token),
    enabled: Boolean(token) && (page === 'profile' || page === 'home'),
  })
  const refundsQuery = useQuery({
    queryKey: ['account-refunds', token],
    queryFn: () => apiRequest<Refund[]>('/orders/refunds', token),
    enabled: Boolean(token) && page === 'profile',
  })

  const historyRecommendationsQuery = useQuery({
    queryKey: ['recommend-history', token],
    queryFn: () => apiRequest<{ status: boolean; data: Product[] }>('/recommendations/history?k=6', token),
    enabled: Boolean(token) && page === 'home',
  })

  const normalizedDeferredSearch = deferredSearch.trim()
  const searchRecommendationsQuery = useQuery({
    queryKey: ['recommend-search', normalizedDeferredSearch],
    queryFn: () => apiRequest<{ status: boolean; data: Product[] }>('/recommendations/search', null, {
      method: 'POST',
      body: JSON.stringify({ input: normalizedDeferredSearch, k: 20 }),
    }),
    enabled: page === 'products' && normalizedDeferredSearch.length >= 2,
  })

  useEffect(() => {
    if (profileQuery.error instanceof ApiError && profileQuery.error.status === 401 && token) {
      window.localStorage.removeItem(tokenStorageKey)
      setToken(null)
      setNotice('Your session expired. Please sign in again.')
    }
  }, [profileQuery.error, token])

  const products = productsQuery.data ?? []
  const selectedProduct = products.find((product) => product.slug === selectedProductSlug)
  const categories = categoriesQuery.data ?? []
  const cart = cartQuery.data ?? []
  const wishlist = wishlistQuery.data ?? []
  const user = profileQuery.data
  const wishlistIds = useMemo(() => new Set(wishlist.map((product) => product._id)), [wishlist])

  const relatedProductsQuery = useQuery({
    queryKey: ['recommend-product', selectedProduct?._id],
    queryFn: () => apiRequest<{ status: boolean; data: Product[] }>('/recommendations/product', null, {
      method: 'POST',
      body: JSON.stringify({ productId: selectedProduct?._id, k: 6 }),
    }),
    enabled: page === 'product-detail' && Boolean(selectedProduct?._id),
  })
  const relatedProducts = relatedProductsQuery.data?.data ?? []

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    const semanticResults = normalizedSearch.length >= 2
      ? searchRecommendationsQuery.data?.data
      : undefined
    const useSemanticSearch = Boolean(semanticResults)
    const baseProducts = semanticResults ?? products
    const filtered = baseProducts.filter((product) => {
      const matchesCategory = activeCategory === 'all' || product.category?.slug === activeCategory
      const matchesSearch = useSemanticSearch || !normalizedSearch
        || `${product.name} ${product.description} ${product.tags?.join(' ')} ${product.category?.name}`.toLowerCase().includes(normalizedSearch)
      return matchesCategory && matchesSearch
    })
    if (sortOrder === 'price-low') return [...filtered].sort((a, b) => a.price - b.price)
    if (sortOrder === 'price-high') return [...filtered].sort((a, b) => b.price - a.price)
    return filtered
  }, [activeCategory, products, search, searchRecommendationsQuery.data, sortOrder])

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0)
  const cartTotal = cart.reduce((total, item) => total + item.product.price * item.quantity, 0)

  function navigate(nextPage: Page) {
    setPage(nextPage)
    setSelectedProductSlug('')
    window.location.hash = nextPage === 'home'
      ? ''
      : nextPage === 'admin-add-product'
        ? '/admin/products/new'
        : `/${nextPage}`
    setAccountMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function navigateToProduct(product: Product) {
    setPage('product-detail')
    setSelectedProductSlug(product.slug)
    window.location.hash = `/products/${encodeURIComponent(product.slug)}`
    setAccountMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function requireSignIn() {
    setLoginOpen(true)
    setNotice('Sign in with the demo admin account to save your bag and favourites.')
  }

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoginError('')
    setLoginPending(true)
    const formData = new FormData(event.currentTarget)
    try {
      const result = await apiRequest<LoginResponse>('/user/login', null, {
        method: 'POST',
        body: JSON.stringify({
          username: formData.get('username'),
          password: formData.get('password'),
        }),
      })
      if (typeof result.token !== 'string' || !result.token.trim()) {
        throw new Error('The backend did not return a session token. Restart the backend and try again.')
      }

      window.localStorage.setItem(tokenStorageKey, result.token)
      setToken(result.token)
      queryClient.setQueryData(['account-profile', result.token], result.user)
      setLoginOpen(false)
      setNotice(`Welcome back, ${result.user.name}.`)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['account-cart', result.token] }),
        queryClient.invalidateQueries({ queryKey: ['account-wishlist', result.token] }),
        queryClient.invalidateQueries({ queryKey: ['account-addresses', result.token] }),
        queryClient.invalidateQueries({ queryKey: ['account-orders', result.token] }),
        queryClient.invalidateQueries({ queryKey: ['recommend-history', result.token] }),
      ])
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Unable to sign in.')
    } finally {
      setLoginPending(false)
    }
  }

  async function handleLogout() {
    const activeToken = token || window.localStorage.getItem(tokenStorageKey)
    if (activeToken && activeToken !== 'undefined') {
      try {
        await apiRequest('/user/logout', activeToken, { method: 'POST' })
      } catch {
        setNotice('Could not confirm sign out with the server.')
      }
    }
    window.localStorage.removeItem(tokenStorageKey)
    setToken(null)
    chatRequest.current?.abort()
    chatRequest.current = null
    setChatSending(false)
    setChatMessages([
      { role: 'assistant', text: 'Hi there! Ask me about a product, your bag, wishlist, or your recent demo orders.' },
    ])
    setAccountMenuOpen(false)
    setLoginOpen(false)
    await queryClient.invalidateQueries()
    navigate('home')
    setNotice('You have been signed out.')
  }

  async function updateCart(product: Product, quantity: number) {
    const activeToken = token || window.localStorage.getItem(tokenStorageKey)
    if (!activeToken || activeToken === 'undefined') return requireSignIn()
    try {
      await apiRequest<CartItem[]>('/user/cart', activeToken, {
        method: 'PUT',
        body: JSON.stringify({ productId: product._id, quantity }),
      })
      await queryClient.invalidateQueries({ queryKey: ['account-cart', activeToken] })
      setNotice(quantity ? `${product.name} added to your bag.` : `${product.name} removed from your bag.`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        window.localStorage.removeItem(tokenStorageKey)
        setToken(null)
        setLoginOpen(true)
      }
      setNotice(error instanceof Error ? error.message : 'Could not update your bag.')
    }
  }

  async function toggleWishlist(product: Product) {
    const activeToken = token || window.localStorage.getItem(tokenStorageKey)
    if (!activeToken || activeToken === 'undefined') return requireSignIn()
    const isSaved = wishlistIds.has(product._id)
    try {
      await apiRequest<Product[]>(`/user/wishlist/${product._id}`, activeToken, { method: isSaved ? 'DELETE' : 'PUT' })
      await queryClient.invalidateQueries({ queryKey: ['account-wishlist', activeToken] })
      setNotice(isSaved ? 'Removed from your wishlist.' : 'Saved to your wishlist.')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        window.localStorage.removeItem(tokenStorageKey)
        setToken(null)
        setLoginOpen(true)
      }
      setNotice(error instanceof Error ? error.message : 'Could not update your wishlist.')
    }
  }

  async function submitAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form).entries())
    try {
      await apiRequest<Address[]>('/user/addresses', token, { method: 'POST', body: JSON.stringify(data) })
      form.reset()
      await queryClient.invalidateQueries({ queryKey: ['account-addresses', token] })
      setNotice('Your address has been saved.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not save your address.')
    }
  }

  async function deleteAddress(addressId: string) {
    if (!token) return
    try {
      await apiRequest<Address[]>(`/user/addresses/${addressId}`, token, { method: 'DELETE' })
      await queryClient.invalidateQueries({ queryKey: ['account-addresses', token] })
      setNotice('Address removed.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not remove the address.')
    }
  }

  async function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    const data = Object.fromEntries(new FormData(event.currentTarget).entries())
    try {
      await apiRequest<User>('/user/profile', token, { method: 'PATCH', body: JSON.stringify(data) })
      await queryClient.invalidateQueries({ queryKey: ['account-profile', token] })
      setNotice('Your profile has been updated.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not update your profile.')
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token) return
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form).entries())
    const body = {
      ...data,
      price: Number(data.price),
      stock: Number(data.stock),
      tags: String(data.tags || '').split(',').map((tag) => tag.trim()).filter(Boolean),
    }
    try {
      await apiRequest<Product>('/products', token, { method: 'POST', body: JSON.stringify(body) })
      form.reset()
      await queryClient.invalidateQueries({ queryKey: ['store-products'] })
      setNotice('Your new product is live in the collection.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not add that product.')
    }
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!token || !selectedAddress) {
      setNotice('Choose a delivery address before continuing.')
      return
    }
    try {
      const result = await apiRequest<{ message: string; order: Order }>('/payments/checkout', token, {
        method: 'POST',
        body: JSON.stringify({ addressId: selectedAddress }),
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['account-cart', token] }),
        queryClient.invalidateQueries({ queryKey: ['account-orders', token] }),
        queryClient.invalidateQueries({ queryKey: ['recommend-history', token] }),
        queryClient.invalidateQueries({ queryKey: ['store-products'] }),
      ])
      setNotice(`${result.message}. Order ${result.order.orderNumber} created.`)
      navigate('profile')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not finish the demo checkout.')
    }
  }

  async function sendChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = chatInput.trim()
    if (!question || chatSending) return
    setChatInput('')
    const conversation = [...chatMessages.slice(-18), { role: 'user' as const, text: question }]
    const assistantIndex = conversation.length
    const request = new AbortController()
    chatRequest.current = request
    setChatMessages([...conversation, { role: 'assistant', text: '' }])
    setChatSending(true)
    try {
      await streamChatResponse(conversation, token, chatSessionId, request.signal, (chunk) => {
        if (request.signal.aborted) return
        setChatMessages((messages) => messages.map((message, index) => (
          index === assistantIndex ? { ...message, text: message.text + chunk } : message
        )))
      }, (path) => {
        navigate(path === '/products' ? 'products' : 'profile')
      })
    } catch (error) {
      if (request.signal.aborted) return
      if (error instanceof ApiError && error.status === 401) {
        window.localStorage.removeItem(tokenStorageKey)
        setToken(null)
        setNotice('Your session expired. Sign in again to continue with personal chat.')
        return
      }
      const message = error instanceof Error ? error.message : 'Could not reach the chat service.'
      setChatMessages((messages) => messages.map((item, index) => (
        index === assistantIndex
          ? { ...item, text: item.text ? `${item.text}\n\n${message}` : message }
          : item
      )))
    } finally {
      if (chatRequest.current === request) {
        chatRequest.current = null
        setChatSending(false)
      }
    }
  }

  async function startChatSession() {
    if (!token) return
    setChatSessionMode('loading')
    setChatSessionError('')
    try {
      const session = await apiRequest<StoredChatSession>('/chat/sessions', token, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      setChatSessionId(session._id)
      setChatMessages([{ role: 'assistant', text: 'A fresh chat, just for you. What can I help with?' }])
      setChatSessionMode('active')
    } catch (error) {
      setChatSessionError(error instanceof Error ? error.message : 'Could not start a new chat.')
      setChatSessionMode('choose')
    }
  }

  async function resumeChatSession(sessionId: string) {
    if (!token) return
    setChatSessionMode('loading')
    setChatSessionError('')
    try {
      const session = await apiRequest<StoredChatSession>(`/chat/sessions/${sessionId}`, token)
      setChatSessionId(session._id)
      setChatMessages(session.messages.length
        ? session.messages.map(({ role, content }) => ({ role, text: content }))
        : [{ role: 'assistant', text: 'Your saved chat is ready. What can I help with?' }])
      setChatSessionMode('active')
    } catch (error) {
      setChatSessionError(error instanceof Error ? error.message : 'Could not load that saved chat.')
      setChatSessionMode('choose')
    }
  }

  function renderProductCard(product: Product, index: number) {
    const quantity = cart.find((item) => item.product._id === product._id)?.quantity ?? 0
    const saved = wishlistIds.has(product._id)
    return (
      <article className="product-card" key={product._id}>
        <div className={`product-visual product-visual-${index % 4}`}>
          <span className="product-category">{product.category?.name || 'Goodfolk pick'}</span>
          <span className="product-number">0{index + 1}</span>
          <button className={`wishlist-toggle ${saved ? 'is-saved' : ''}`} type="button" aria-label={saved ? `Remove ${product.name} from wishlist` : `Add ${product.name} to wishlist`} onClick={() => void toggleWishlist(product)}>
            <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
          </button>
          {product.imageUrl && !product.imageUrl.includes('example.com/images/') ? (
            <img className="product-photo" src={product.imageUrl} alt={product.name} onError={(event) => { event.currentTarget.hidden = true }} />
          ) : product.slug.includes('headphone') ? (
              <div className="visual-headphones"><span /><i /><b /></div>
            ) : product.slug.includes('charger') ? (
              <div className="visual-charger"><span /><i /></div>
            ) : (
              <div className="visual-mug"><span /></div>
            )}
          <span className="visual-sparkle sparkle-one">✳</span>
          <span className="visual-sparkle sparkle-two">✳</span>
          {product.stock === 0 && <span className="sold-out-tag">All gone for now</span>}
        </div>
        <div className="product-info">
          <div className="product-title-row">
            <div><button className="product-title-link" type="button" onClick={() => navigateToProduct(product)}>{product.name}</button><span>{product.description}</span><button className="product-details-link" type="button" onClick={() => navigateToProduct(product)}>View details <ArrowRight size={12} /></button></div>
            <strong>{formatPrice(product.price)}</strong>
          </div>
          <div className="product-card-footer">
            <span className={product.stock > 0 ? 'stock-label' : 'stock-label stock-empty'}>
              <span />{product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
            </span>
            {quantity > 0 ? (
              <div className="mini-quantity">
                <button type="button" aria-label={`Remove one ${product.name}`} onClick={() => void updateCart(product, quantity - 1)}><Minus size={13} /></button>
                <span>{quantity} in bag</span>
                <button type="button" aria-label={`Add one ${product.name}`} disabled={quantity >= product.stock} onClick={() => void updateCart(product, quantity + 1)}><Plus size={13} /></button>
              </div>
            ) : (
              <button className="add-button" type="button" disabled={product.stock === 0} onClick={() => void updateCart(product, 1)}>
                Add to bag <Plus size={14} />
              </button>
            )}
          </div>
        </div>
      </article>
    )
  }

  const productGrid = (items: Product[]) => (
    <div className="product-grid">
      {items.map((product, index) => renderProductCard(product, index))}
    </div>
  )

  const loginDialog = loginOpen && (
    <div className="overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLoginOpen(false) }}>
      <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="login-title">
        <button className="icon-button login-close" type="button" aria-label="Close sign in" onClick={() => setLoginOpen(false)}><X size={19} /></button>
        <div className="login-icon"><LockKeyhole size={21} /></div>
        <p className="eyebrow">GOOD TO SEE YOU</p>
        <h2 id="login-title">Welcome <em>back.</em></h2>
        <p className="login-caption">Sign in to save your bag, wishlist, and profile.</p>
        <form onSubmit={(event) => { void handleLogin(event) }}>
          <label>Username<input name="username" autoComplete="username" required /></label>
          <label>Password<input name="password" autoComplete="current-password" type="password" required /></label>
          {loginError && <p className="login-error" role="alert">{loginError}</p>}
          <button className="checkout-button" type="submit" disabled={loginPending}>
            {loginPending ? <LoaderCircle size={16} className="spin" /> : <><span>Sign in</span><ArrowRight size={16} /></>}
          </button>
        </form>
        <p className="demo-hint">Demo account: <strong>admin</strong> · <strong>admin@123</strong></p>
      </section>
    </div>
  )

  return (
    <main className="storefront">
      <div className="announcement">
        <Sparkles size={14} />
        <span>A little something good for your everyday</span>
        <span className="announcement-separator">·</span>
        <span>Free shipping on orders over $75</span>
      </div>

      <header className="site-header">
        <button className="wordmark wordmark-button" type="button" onClick={() => navigate('home')} aria-label="Goodfolk home">
          goodfolk<span>.</span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === 'home' ? 'nav-active' : ''} type="button" onClick={() => navigate('home')}>Home</button>
          <button className={page === 'products' ? 'nav-active' : ''} type="button" onClick={() => navigate('products')}>Shop all</button>
          <button type="button" onClick={() => { setActiveCategory('electronics'); navigate('products') }}>Tech</button>
          <button type="button" onClick={() => { setActiveCategory('home-living'); navigate('products') }}>Home goods</button>
        </nav>
        <div className="header-actions">
          {user ? (
            <div className="account-menu-wrap">
              <button className="account-button signed-in" type="button" onClick={() => setAccountMenuOpen((open) => !open)}>
                <span className="account-avatar">{user.name.charAt(0)}</span>
                <span>{user.name}</span>
                <ChevronDown size={15} />
              </button>
              {accountMenuOpen && (
                <div className="account-dropdown">
                  <button type="button" onClick={() => navigate('profile')}><UserRound size={15} /> My profile</button>
                  <button type="button" onClick={() => navigate('wishlist')}><Heart size={15} /> Wishlist</button>
                  <button type="button" onClick={() => navigate('cart')}><ShoppingBag size={15} /> My bag</button>
                  {user.role === 'admin' && <button type="button" onClick={() => navigate('admin-add-product')}><Plus size={15} /> Add a product</button>}
                  <button type="button" onClick={() => void handleLogout()}><LogOut size={15} /> Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <button className="account-button" type="button" onClick={() => setLoginOpen(true)}>
              <LogIn size={17} /><span>Sign in</span>
            </button>
          )}
          <button className="bag-button" type="button" onClick={() => navigate('cart')} aria-label={`Open bag, ${cartCount} items`}>
            <ShoppingBag size={19} strokeWidth={1.8} /><span>Bag</span><span className="bag-count">{cartCount}</span>
          </button>
        </div>
      </header>

      {notice && <div className="notice-banner" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><X size={14} /></button></div>}

      {page === 'home' && (
        <>
          <section className="hero">
            <div className="hero-content">
              <div className="hero-kicker"><span /> THE EVERYDAY EDITION</div>
              <h1>Good things,<br /><em>well chosen.</em></h1>
              <p>Considered essentials for the way you live, work, and unwind. Less scrolling, more finding your new favourite.</p>
              <button className="hero-cta" type="button" onClick={() => navigate('products')}>Explore the collection <ArrowRight size={17} /></button>
              <div className="hero-note"><span className="note-star">✳</span> Thoughtfully picked. Made to last.</div>
            </div>
            <div className="hero-art" aria-label="A curated collection of home and tech essentials">
              <div className="hero-sun" />
              <div className="art-sticker sticker-top">GOOD<br />FINDS</div>
              <div className="art-table">
                <div className="art-mug"><span /></div>
                <div className="art-headphones"><div className="earcup earcup-left" /><div className="headband" /><div className="earcup earcup-right" /></div>
                <div className="art-book"><span>THE SLOW<br />MORNING</span></div>
                <div className="art-plant"><i /><i /><i /><b /></div>
              </div>
              <div className="art-sticker sticker-bottom">A LITTLE<br />JOY, DAILY <Sparkles size={14} /></div>
              <div className="hero-art-caption">Objects for a life well lived <span>✳</span></div>
            </div>
          </section>
          <section className="perks-row" aria-label="Store benefits">
            <div><PackageCheck size={19} /><span>Thoughtful quality</span></div><span className="perk-divider" />
            <div><Sparkles size={18} /><span>Small-batch favourites</span></div><span className="perk-divider" />
            <div><LockKeyhole size={17} /><span>Easy, secure checkout</span></div><span className="perk-divider" />
            <div><CircleHelp size={18} /><span>Here when you need us</span></div>
          </section>
          <section className="home-featured">
            <div className="section-heading">
              <div><p className="eyebrow">A FEW GOOD FINDS</p><h2>Small joys, <em>big everyday.</em></h2></div>
              <button className="text-link" type="button" onClick={() => navigate('products')}>Browse everything <ArrowRight size={15} /></button>
            </div>
            {productsQuery.isError
              ? <div className="error-state"><p>The collection is taking a moment.</p><span>Start the backend server and refresh to load products.</span><button type="button" onClick={() => void productsQuery.refetch()}>Try again</button></div>
              : productsQuery.isLoading
                ? <div className="loading-state"><LoaderCircle className="spin" size={23} /> Finding the good stuff...</div>
                : productGrid((historyRecommendationsQuery.data?.data?.length
                  ? historyRecommendationsQuery.data.data
                  : products).slice(0, 3))}
          </section>
          <section className="closing-banner"><div className="closing-star">✳</div><p>MAKE ROOM FOR</p><h2>The things that<br /><em>make your day.</em></h2><button type="button" onClick={() => navigate('products')}>Shop the edit <ArrowRight size={16} /></button></section>
        </>
      )}

      {page === 'products' && (
        <section className="page-section products-page">
          <div className="page-heading">
            <div><p className="eyebrow">THE GOOD STUFF</p><h1>Find your new <em>favourite.</em></h1><p>Useful little things, chosen with care.</p></div>
            {user?.role === 'admin' && <button className="text-link" type="button" onClick={() => navigate('admin-add-product')}>Add a product <Plus size={15} /></button>}
          </div>
          <div className="shop-controls">
            <div className="category-tabs" aria-label="Filter by category">
              <button className={activeCategory === 'all' ? 'category-tab active' : 'category-tab'} type="button" onClick={() => setActiveCategory('all')}>Everything</button>
              {categories.map((category) => <button className={activeCategory === category.slug ? 'category-tab active' : 'category-tab'} key={category._id} type="button" onClick={() => setActiveCategory(category.slug)}>{category.slug === 'electronics' ? <Headphones size={14} /> : <Home size={14} />}{category.name}</button>)}
            </div>
            <div className="shop-tools">
              <label className="search-box"><Search size={16} /><input aria-label="Search products" placeholder="Find something..." value={search} onChange={(event) => setSearch(event.target.value)} />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch('')}><X size={14} /></button>}</label>
              <label className="sort-box"><ArrowDownUp size={15} /><select aria-label="Sort products" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}><option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
            </div>
          </div>
          {productsQuery.isLoading && <div className="loading-state"><LoaderCircle className="spin" size={23} /> Finding the good stuff...</div>}
          {productsQuery.isError && <div className="error-state"><p>We couldn’t connect to the shop just yet.</p><span>Start the backend server and refresh to load the sample collection.</span><button type="button" onClick={() => void productsQuery.refetch()}>Try again</button></div>}
          {!productsQuery.isLoading && !productsQuery.isError && filteredProducts.length === 0 && <div className="empty-state"><Search size={20} /><p>No finds just yet.</p><span>Try another search or category.</span></div>}
          {!productsQuery.isLoading && !productsQuery.isError && filteredProducts.length > 0 && productGrid(filteredProducts)}
        </section>
      )}

      {page === 'product-detail' && (
        <section className="page-section product-detail-page">
          <button className="text-link detail-back-link" type="button" onClick={() => navigate('products')}><ArrowRight className="back-arrow" size={15} /> Back to all finds</button>
          {productsQuery.isLoading ? (
            <div className="loading-state"><LoaderCircle className="spin" size={23} /> Finding your good thing...</div>
          ) : !selectedProduct ? (
            <div className="empty-state"><Search size={22} /><p>We couldn’t find that product.</p><span>It may have moved from the collection.</span><button className="text-link" type="button" onClick={() => navigate('products')}>Browse products <ArrowRight size={14} /></button></div>
          ) : (
            <article className="product-detail">
              <div className={`product-detail-art product-visual-${products.indexOf(selectedProduct) % 4}`}>
                {selectedProduct.imageUrl && !selectedProduct.imageUrl.includes('example.com/images/')
                  ? <img className="product-photo" src={selectedProduct.imageUrl} alt={selectedProduct.name} />
                  : <ProductArtwork product={selectedProduct} />}
                <span className="product-detail-category">{selectedProduct.category?.name || 'Goodfolk pick'}</span>
                <span className="visual-sparkle sparkle-one">✳</span><span className="visual-sparkle sparkle-two">✳</span>
                <span className="product-art-caption">GOOD THINGS, WELL CHOSEN</span>
              </div>
              <div className="product-detail-info">
                <p className="detail-edition"><span>GOODFOLK OBJECT No. {String(products.indexOf(selectedProduct) + 1).padStart(2, '0')}</span><span>✳ PICKED WITH CARE</span></p>
                <p className="eyebrow">A THOUGHTFUL EVERYDAY FIND</p>
                <h1>{selectedProduct.name}</h1>
                <p className="detail-price">{formatPrice(selectedProduct.price)} <span>· a little everyday upgrade</span></p>
                <p className="detail-description">{selectedProduct.description || 'A thoughtfully chosen find for your everyday.'}</p>
                <div className="detail-usecase"><span className="detail-usecase-mark">“</span><p>Made for the little moments that make a day feel like your own.</p></div>
                <div className="detail-stock"><span />{selectedProduct.stock > 0 ? `${selectedProduct.stock} in stock and ready to find a home` : 'Out of stock'}</div>
                <div className="detail-tags" aria-label="Product tags">
                  {(selectedProduct.tags?.length ? selectedProduct.tags : [selectedProduct.category?.slug || 'goodfolk-pick']).map((tag) => <span className="detail-tag" key={tag}>#{tag}</span>)}
                </div>
                <div className="detail-actions">
                  <button className="checkout-button" type="button" disabled={selectedProduct.stock === 0} onClick={() => void updateCart(selectedProduct, (cart.find((item) => item.product._id === selectedProduct._id)?.quantity ?? 0) + 1)}>Add to bag <ShoppingBag size={15} /></button>
                  <button className={`detail-wishlist ${wishlistIds.has(selectedProduct._id) ? 'is-saved' : ''}`} type="button" onClick={() => void toggleWishlist(selectedProduct)}><Heart size={16} fill={wishlistIds.has(selectedProduct._id) ? 'currentColor' : 'none'} />{wishlistIds.has(selectedProduct._id) ? 'Saved to wishlist' : 'Add to wishlist'}</button>
                </div>
                <div className="detail-reassurance"><span><PackageCheck size={15} /> Considered quality</span><span><Sparkles size={14} /> A little joy, daily</span></div>
              </div>
            </article>
          )}
          {selectedProduct && relatedProducts.length > 0 && (
            <section className="home-featured detail-related-products">
              <div className="section-heading">
                <div><p className="eyebrow">YOU MAY ALSO LIKE</p><h2>Good matches for <em>this find.</em></h2></div>
              </div>
              {productGrid(relatedProducts)}
            </section>
          )}
        </section>
      )}

      {page === 'admin-add-product' && (
        <section className="page-section admin-product-page">
          {!token ? (
            <div className="signed-out-card">
              <LockKeyhole size={28} />
              <h1>Admin sign-in <em>required.</em></h1>
              <p>Sign in with the admin account to add products to the store.</p>
              <button className="checkout-button" type="button" onClick={() => setLoginOpen(true)}>Admin sign in <ArrowRight size={15} /></button>
            </div>
          ) : profileQuery.isLoading ? (
            <div className="loading-state"><LoaderCircle className="spin" size={23} /> Checking admin access...</div>
          ) : user?.role !== 'admin' ? (
            <div className="signed-out-card">
              <LockKeyhole size={28} />
              <h1>Admin access <em>only.</em></h1>
              <p>This page is only available to the store administrator.</p>
              <button className="outline-button" type="button" onClick={() => navigate('products')}>Back to the shop <ArrowRight size={15} /></button>
            </div>
          ) : (
            <>
              <div className="page-heading">
                <div><p className="eyebrow">STOREKEEPER’S CORNER</p><h1>Add a new <em>good thing.</em></h1><p>Create a product for the Goodfolk collection.</p></div>
                <button className="outline-button" type="button" onClick={() => navigate('products')}>Back to products <ArrowRight size={14} /></button>
              </div>
              <section className="admin-product-form">
                <form className="form-grid" onSubmit={(event) => { void createProduct(event) }}>
                  <label>Product name<input name="name" required maxLength={100} /></label>
                  <label>Category<select name="categoryId" required defaultValue=""><option value="" disabled>Choose a category</option>{categories.map((category) => <option value={category._id} key={category._id}>{category.name}</option>)}</select></label>
                  <label>Price<input name="price" type="number" min="0" step="0.01" required /></label>
                  <label>Stock<input name="stock" type="number" min="0" step="1" required /></label>
                  <label className="form-wide">Description<textarea name="description" rows={3} /></label>
                  <label className="form-wide">Tags<input name="tags" placeholder="wireless, audio, bestseller" /><span className="field-hint">Separate tags with commas. Add up to 12 tags.</span></label>
                  <label className="form-wide">Image URL (optional)<input name="imageUrl" type="url" /></label>
                  <button className="checkout-button form-wide" type="submit">Add product <Plus size={15} /></button>
                </form>
              </section>
            </>
          )}
        </section>
      )}

      {page === 'profile' && (
        <section className="page-section account-page">
          {!token ? (
            <div className="signed-out-card"><UserRound size={28} /><h1>Your corner of <em>Goodfolk.</em></h1><p>Sign in to manage your profile, delivery addresses, and orders.</p><button className="checkout-button" type="button" onClick={() => setLoginOpen(true)}>Sign in <ArrowRight size={15} /></button></div>
          ) : (
            <>
              <div className="page-heading"><div><p className="eyebrow">YOUR LITTLE CORNER</p><h1>My <em>profile.</em></h1><p>Everything you need, all in one place.</p></div><button className="outline-button" type="button" onClick={() => void handleLogout()}><LogOut size={15} /> Sign out</button></div>
              {user && <section className="account-card"><div className="card-title"><div className="section-icon"><UserRound size={18} /></div><div><h2>About you</h2><p>Your demo account details</p></div></div><form className="form-grid" onSubmit={(event) => { void updateProfile(event) }}><label>Name<input name="name" required defaultValue={user.name} /></label><label>Email<input name="email" type="email" required defaultValue={user.email} /></label><label>Username<input value={user.username} disabled /></label><button className="outline-button" type="submit">Save changes <Check size={14} /></button></form></section>}
              <section className="account-card"><div className="card-title"><div className="section-icon"><Home size={18} /></div><div><h2>Delivery addresses</h2><p>Save a spot for your good finds.</p></div></div>
                {addressesQuery.data?.map((address) => <article className="address-row" key={address._id}><div><strong>{address.label}</strong><span>{address.recipient} · {address.line1}{address.line2 ? `, ${address.line2}` : ''}, {address.city}, {address.state} {address.postalCode}, {address.country}</span></div><button className="icon-button" type="button" aria-label={`Remove ${address.label} address`} onClick={() => void deleteAddress(address._id)}><Trash2 size={15} /></button></article>)}
                <form className="form-grid address-form" onSubmit={(event) => { void submitAddress(event) }}><label>Label<input name="label" placeholder="Home" required /></label><label>Recipient<input name="recipient" required /></label><label className="form-wide">Address line 1<input name="line1" required /></label><label className="form-wide">Address line 2 (optional)<input name="line2" /></label><label>City<input name="city" required /></label><label>State / region<input name="state" required /></label><label>Postal code<input name="postalCode" required /></label><label>Country<input name="country" required /></label><button className="outline-button form-wide" type="submit"><Plus size={15} /> Add address</button></form>
              </section>
              <section className="account-card"><div className="card-title"><div className="section-icon"><PackageCheck size={18} /></div><div><h2>Recent orders</h2><p>Sample orders and simulated checkouts.</p></div></div>
                <div className="account-records-scroll" role="region" aria-label="Recent orders" tabIndex={0}>
                  {ordersQuery.isLoading && <div className="loading-state"><LoaderCircle size={20} className="spin" /> Loading orders...</div>}
                  {ordersQuery.isError && <p className="login-error">Couldn’t load your orders. Please try refreshing.</p>}
                  {ordersQuery.data?.length === 0 && <div className="empty-state compact-empty"><p>No orders yet.</p><span>Your next good find is waiting.</span></div>}
                  {ordersQuery.data?.map((order) => <article className="order-card" key={order._id}><div className="order-card-top"><div><span className="order-label">ORDER</span><strong>{order.orderNumber}</strong></div><span className="order-status"><Check size={13} /> {order.status}</span></div><div className="order-products">{order.items.map((item, index) => <div key={`${order._id}-${index}`}><span>{item.product.name}</span><span>× {item.quantity}</span></div>)}</div><div className="order-total"><span>Total · demo payment</span><strong>{formatPrice(order.totalAmount)}</strong></div></article>)}
                </div>
              </section>
              <section className="account-card"><div className="card-title"><div className="section-icon"><CircleHelp size={18} /></div><div><h2>Refund requests</h2><p>Sample requests only; no real refunds are being processed.</p></div></div>
                <div className="account-records-scroll" role="region" aria-label="Refund requests" tabIndex={0}>
                  {refundsQuery.isLoading && <div className="loading-state"><LoaderCircle size={20} className="spin" /> Loading refund requests...</div>}
                  {refundsQuery.isError && <p className="login-error">Couldn’t load your refund requests. Please try refreshing.</p>}
                  {refundsQuery.data?.length === 0 && <div className="empty-state compact-empty"><p>No refund requests.</p><span>There are no demo refund records on this account.</span></div>}
                  {refundsQuery.data?.map((refund) => <article className="refund-card" key={refund._id}><div className="order-card-top"><div><span className="order-label">REFUND REQUEST</span><strong>{refund.refundNumber}</strong></div><span className={`refund-status refund-status-${refund.status}`}>{refund.status}</span></div><div className="refund-detail"><span>Order {refund.order?.orderNumber || 'unavailable'}</span><strong>{formatPrice(refund.amount)}</strong></div><p>{refund.reason}</p><small>Demo record only · no money has been returned</small></article>)}
                </div>
              </section>
            </>
          )}
        </section>
      )}

      {page === 'wishlist' && (
        <section className="page-section account-page">
          {!token ? <div className="signed-out-card"><Heart size={28} /><h1>Your saved <em>favourites.</em></h1><p>Sign in to keep all your good finds together.</p><button className="checkout-button" type="button" onClick={() => setLoginOpen(true)}>Sign in <ArrowRight size={15} /></button></div> : <>
            <div className="page-heading"><div><p className="eyebrow">A LITTLE LIST OF LOVES</p><h1>Your <em>wishlist.</em></h1><p>Keep the things you’re thinking about close.</p></div><span className="product-total">{wishlist.length} saved</span></div>
            {wishlistQuery.isLoading && <div className="loading-state"><LoaderCircle size={20} className="spin" /> Gathering your favourites...</div>}
            {!wishlistQuery.isLoading && wishlist.length === 0 && <div className="empty-state"><Heart size={24} /><p>Nothing saved just yet.</p><span>Tap the heart on anything you love.</span><button className="text-link" type="button" onClick={() => navigate('products')}>Find your favourites <ArrowRight size={15} /></button></div>}
            {wishlist.length > 0 && productGrid(wishlist)}
          </>}
        </section>
      )}

      {page === 'cart' && (
        <section className="page-section account-page">
          {!token ? <div className="signed-out-card"><ShoppingBag size={28} /><h1>Your bag of <em>good things.</em></h1><p>Sign in to save your bag between visits.</p><button className="checkout-button" type="button" onClick={() => setLoginOpen(true)}>Sign in <ArrowRight size={15} /></button></div> : <>
            <div className="page-heading"><div><p className="eyebrow">YOUR GOOD FINDS</p><h1>Your <em>bag.</em></h1><p>A few lovely things for the everyday.</p></div><span className="product-total">{cartCount} items</span></div>
            {cartQuery.isLoading && <div className="loading-state"><LoaderCircle size={20} className="spin" /> Opening your bag...</div>}
            {!cartQuery.isLoading && cart.length === 0 && <div className="empty-state"><ShoppingBag size={24} /><p>Your bag is taking a breather.</p><span>When you find something you love, it’ll be right here.</span><button className="text-link" type="button" onClick={() => navigate('products')}>Back to the good stuff <ArrowRight size={15} /></button></div>}
            {cart.length > 0 && <div className="cart-layout"><div className="cart-list">{cart.map(({ product, quantity }) => <article className="cart-line" key={product._id}><div className="cart-line-art"><ShoppingBag size={21} /></div><div className="cart-line-info"><h2>{product.name}</h2><p>{product.description}</p><span>{formatPrice(product.price)} each</span><div className="mini-quantity"><button type="button" aria-label={`Remove one ${product.name}`} onClick={() => void updateCart(product, quantity - 1)}><Minus size={13} /></button><span>{quantity}</span><button type="button" aria-label={`Add one ${product.name}`} disabled={quantity >= product.stock} onClick={() => void updateCart(product, quantity + 1)}><Plus size={13} /></button></div></div><div className="cart-line-end"><strong>{formatPrice(product.price * quantity)}</strong><button className="remove-button" type="button" onClick={() => void updateCart(product, 0)}><Trash2 size={14} /> Remove</button></div></article>)}</div>
              <aside className="checkout-card"><p className="eyebrow">DEMO CHECKOUT</p><h2>Almost <em>yours.</em></h2><div className="checkout-total"><span>Subtotal</span><strong>{formatPrice(cartTotal)}</strong></div><p className="checkout-disclaimer">No real payment is collected. This creates a sample order and updates demo stock.</p>
                <form onSubmit={(event) => { void checkout(event) }}><label className="address-select-label">Deliver to<select required value={selectedAddress} onChange={(event) => setSelectedAddress(event.target.value)}><option value="">Choose a saved address</option>{addressesQuery.data?.map((address) => <option value={address._id} key={address._id}>{address.label} — {address.city}</option>)}</select></label>
                  {(!addressesQuery.data || addressesQuery.data.length === 0) && <button className="text-link" type="button" onClick={() => navigate('profile')}>Add an address first <ArrowRight size={14} /></button>}
                  <button className="checkout-button" type="submit" disabled={!addressesQuery.data?.length}>Make demo payment <LockKeyhole size={15} /></button>
                </form>
              </aside></div>}
          </>}
        </section>
      )}

      <footer className="site-footer"><button className="wordmark footer-wordmark wordmark-button" type="button" onClick={() => navigate('home')}>goodfolk<span>.</span></button><span>Good things for ordinary days.</span><span>Made with a little more thought <span className="footer-heart">♥</span></span></footer>

      <button className={`chat-launcher ${chatOpen ? 'chat-launcher-open' : ''}`} type="button" aria-label={chatOpen ? 'Close Goodfolk helper' : 'Open Goodfolk helper'} onClick={() => setChatOpen((open) => !open)}>{chatOpen ? <X size={21} /> : <><Sparkles size={18} /><span>Need a hand?</span></>}</button>
      {chatOpen && (
        <section className="chat-window" aria-label="Goodfolk chat helper">
          <div className="chat-window-head">
            <span className="chat-avatar"><Sparkles size={15} /></span>
            <div><strong>Goodfolk assistant</strong><span>{token ? 'Product advice, cart & wishlist help, and order/refund info.' : 'Product advice and shopping help. Sign in for account support.'}</span></div>
            {token && chatSessionMode === 'active' && <button className="chat-new-button" type="button" onClick={() => { chatRequest.current?.abort(); chatRequest.current = null; setChatSending(false); setChatSessionMode('choose'); setChatSessionReload((count) => count + 1) }}>New chat</button>}
            <button className="icon-button" type="button" aria-label="Close chat" onClick={() => setChatOpen(false)}><X size={16} /></button>
          </div>
          {token && chatSessionMode !== 'active' ? (
            <div className="chat-session-picker">
              {chatSessionMode === 'loading' ? (
                <div className="loading-state"><LoaderCircle size={20} className="spin" /> Loading your chats...</div>
              ) : (
                <>
                  <p className="eyebrow">YOUR CHAT HISTORY</p>
                  <h3>{chatSessions.length ? 'Pick up where you left off.' : 'Start a new conversation.'}</h3>
                  <p className="chat-session-description">{chatSessions.length ? 'Continue a saved chat, or start fresh and clear the previous chat history.' : 'Your signed-in chat history will be saved here.'}</p>
                  {chatSessionError && <p className="login-error" role="alert">{chatSessionError}</p>}
                  <div className="chat-session-list">
                    {chatSessions.map((session) => (
                      <button className="chat-session-item" type="button" key={session._id} aria-label={`Continue chat: ${session.title || 'New conversation'}`} onClick={() => void resumeChatSession(session._id)}>
                        <strong>{session.title || 'New conversation'}</strong>
                        <span>{session.lastMessage || 'No messages yet'}</span>
                        <small>Continue · {new Date(session.updatedAt).toLocaleDateString()}</small>
                      </button>
                    ))}
                  </div>
                  <button className="checkout-button" type="button" onClick={() => void startChatSession()}>
                    <Plus size={15} /> Start a new chat
                  </button>
                  {chatSessionError && <button className="text-link" type="button" onClick={() => setChatSessionReload((count) => count + 1)}>Try loading history again</button>}
                </>
              )}
            </div>
          ) : (
            <>
              <div className="chat-transcript" aria-live="polite">
                {chatMessages.map((message, index) => message.text && <div className={`chat-bubble chat-bubble-${message.role}`} key={`${message.role}-${index}`}>{message.role === 'assistant' ? renderChatContent(message.text) : message.text}</div>)}
                {chatSending && <p className="chat-bubble chat-bubble-assistant chat-typing"><LoaderCircle size={14} className="spin" /> Thinking...</p>}
                <div ref={chatTranscriptEnd} />
              </div>
              <form className="chat-input" onSubmit={(event) => { void sendChat(event) }}>
                <input aria-label="Ask the Goodfolk assistant" placeholder={token ? 'Ask about your bag or orders...' : 'Ask about products or sign in...'} value={chatInput} onChange={(event) => setChatInput(event.target.value)} disabled={chatSending} />
                <button type="submit" aria-label="Send message" disabled={!chatInput.trim() || chatSending}>{chatSending ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}</button>
              </form>
            </>
          )}
          <p className="chat-demo-note">Powered by the Goodfolk chat API</p>
        </section>
      )}

      {loginDialog}
    </main>
  )
}

export default App
